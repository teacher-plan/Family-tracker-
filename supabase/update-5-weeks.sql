-- الدفعة الأولى: تعديل الأطفال والبنود، ونهاية أسبوع تلقائية مع سجل الأبطال، وتقرير الأسبوع.
-- يُشغَّل بعد update-2-oasis.sql، وتكراره لا يضر. ولا يُعاد تشغيل update-2 بعده.
begin;

alter table batal.families add column if not exists auto_week boolean not null default true;
create table if not exists batal.weeks(
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references batal.families on delete cascade,
  starts timestamptz not null,
  ends timestamptz not null
);
create index if not exists weeks_family on batal.weeks(family_id,ends desc);
create table if not exists batal.week_scores(
  week_id uuid not null references batal.weeks on delete cascade,
  child_id uuid not null references batal.children on delete cascade,
  points int not null,
  primary key(week_id,child_id)
);
alter table batal.weeks enable row level security;
alter table batal.week_scores enable row level security;

create or replace function batal.week_points(p_child uuid,p_from timestamptz,p_to timestamptz) returns int language sql stable set search_path='' as
$$ select greatest(0,coalesce(sum(points),0))::int from batal.ledger where child_id=p_child and kind<>'reward' and created_at>=p_from and created_at<p_to $$;

-- يغلق أسبوعًا ويحفظ نقاطه. الأسبوع الذي لم يحدث فيه شيء لا يُسجَّل
create or replace function batal.close_week(p_family uuid,p_from timestamptz,p_to timestamptz) returns void language plpgsql set search_path='' as $$
declare w uuid;
begin
  if exists(select 1 from batal.ledger l join batal.children c on c.id=l.child_id
            where c.family_id=p_family and l.kind<>'reward' and l.created_at>=p_from and l.created_at<p_to) then
    insert into batal.weeks(family_id,starts,ends) values(p_family,p_from,p_to) returning id into w;
    insert into batal.week_scores select w,c.id,batal.week_points(c.id,p_from,p_to) from batal.children c where c.family_id=p_family and c.created_at<p_to;
  end if;
  update batal.families set week_start=p_to where id=p_family;
end $$;

-- الأسبوع التلقائي يبدأ كل يوم أحد بتوقيت مسقط. ومن غاب أسابيع تُغلق له أسبوعًا أسبوعًا
create or replace function batal.roll_week(p_family uuid) returns void language plpgsql set search_path='' as $$
declare sun timestamptz:=((batal.today()-extract(dow from batal.today())::int)::timestamp) at time zone 'Asia/Muscat'; st timestamptz; d date;
begin
  if not exists(select 1 from batal.families where id=p_family and auto_week and week_start<sun) then return; end if;
  select week_start into st from batal.families where id=p_family for update;
  while st<sun loop
    d:=(st at time zone 'Asia/Muscat')::date;
    d:=d-extract(dow from d)::int+7;
    perform batal.close_week(p_family,st,d::timestamp at time zone 'Asia/Muscat');
    st:=d::timestamp at time zone 'Asia/Muscat';
  end loop;
end $$;

-- كما كانت، ومعها إغلاق الأسبوع إن حان وقته
create or replace function batal.auth(p_token text,p_parent boolean) returns batal.sessions
language plpgsql security definer set search_path='' as $$
declare s batal.sessions;
begin
  update batal.sessions set last_seen=now()
   where token_hash=batal.hash(p_token) and last_seen>now()-interval '180 days' returning * into s;
  if s.token_hash is null then raise exception 'SESSION'; end if;
  if p_parent and s.role<>'parent' then raise exception 'PARENT_ONLY'; end if;
  perform batal.roll_week(s.family_id);
  return s;
end $$;

create or replace function batal.week(p_family uuid) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('auto',f.auto_week,'last',(
    select jsonb_build_object('id',w.id,'ends',w.ends,'scores',(select jsonb_agg(jsonb_build_object('c',x.child_id,'p',x.points) order by x.points desc) from batal.week_scores x where x.week_id=w.id))
    from batal.weeks w where w.family_id=f.id and w.ends>now()-interval '7 days' order by w.ends desc limit 1))
  from batal.families f where f.id=p_family
$$;
create or replace function batal.state(s batal.sessions) returns jsonb language sql stable set search_path='' as
$$ select batal.state_core(s)||jsonb_build_object('oasis',batal.oasis(s.family_id),'week',batal.week(s.family_id)) $$;

-- خطوتان منفصلتان، حتى تظهر نهاية الأسبوع في القراءة نفسها
create or replace function public.get_state(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,false);
begin return batal.state(s); end $$;

create or replace function public.new_week(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true); st timestamptz;
begin
  select week_start into st from batal.families where id=s.family_id for update;
  perform batal.close_week(s.family_id,st,now());
  return batal.state(s);
end $$;

create or replace function public.set_auto_week(p_token text,p_on boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true);
begin
  update batal.families set auto_week=p_on where id=s.family_id;
  perform batal.roll_week(s.family_id);
  return batal.state(s);
end $$;

-- p_keep_photo: تبقى الصورة الحالية كما هي
create or replace function public.update_child(p_token text,p_child uuid,p_name text,p_age int,p_avatar int,p_photo text,p_keep_photo boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true);
begin
  perform batal.need_child(s.family_id,p_child);
  update batal.children set name=btrim(p_name),age=p_age,avatar_idx=coalesce(p_avatar,avatar_idx),
    photo_url=case when p_keep_photo then photo_url else p_photo end where id=p_child;
  return batal.state(s);
end $$;

-- النقاط المكتسبة سابقًا تبقى كما سُجّلت، والسعر أو النقاط الجديدة لما بعد التعديل
create or replace function public.update_item(p_token text,p_item uuid,p_icon text,p_name text,p_points int,p_time text,p_day text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true); n int;
begin
  update batal.items set icon=p_icon,name=btrim(p_name),points=p_points,time_label=nullif(btrim(p_time),''),day_of_week=coalesce(p_day,'all')
   where id=p_item and family_id=s.family_id and active;
  get diagnostics n=row_count;
  if n=0 then raise exception 'NOT_FOUND'; end if;
  return batal.state(s);
end $$;

-- الأسبوع الحالي وآخر ثمانية أسابيع: لكل طفل نقاطه وما أنجزه وما لم ينجزه
create or replace function public.week_report(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true);
begin
  return (
    with w as (
      select null::uuid id,week_start starts,'infinity'::timestamptz ends from batal.families where id=s.family_id
      union all (select id,starts,ends from batal.weeks where family_id=s.family_id order by ends desc limit 8))
    select jsonb_agg(jsonb_build_object('id',w.id,'from',(w.starts at time zone 'Asia/Muscat')::date,
      'to',case when w.id is null then batal.today() else ((w.ends-interval '1 second') at time zone 'Asia/Muscat')::date end,
      'kids',coalesce((select jsonb_agg(jsonb_build_object('c',c.id,
          'points',case when w.id is null then batal.week_points(c.id,w.starts,w.ends) else x.points end,
          'days',(select count(distinct l.day) from batal.ledger l where l.child_id=c.id and l.kind='task' and l.created_at>=w.starts and l.created_at<w.ends),
          'items',coalesce((select jsonb_agg(jsonb_build_object('name',i.name,'icon',i.icon,'kind',i.kind,'yes',q.yes,'no',q.no) order by q.yes desc,i.created_at)
            from (select item_id,sum(yes)::int yes,sum(no)::int no from (
                select l.item_id,1 yes,0 no from batal.ledger l where l.child_id=c.id and l.kind in('task','penalty') and l.created_at>=w.starts and l.created_at<w.ends
                union all
                select m.item_id,0,1 from batal.marks m where m.child_id=c.id and m.status='failed' and (m.day+time '12:00') at time zone 'Asia/Muscat'>=w.starts and (m.day+time '12:00') at time zone 'Asia/Muscat'<w.ends
              ) z group by item_id) q join batal.items i on i.id=q.item_id),'[]'),
          'learned',coalesce((select jsonb_agg(k.title order by d.created_at) from batal.content_done d join batal.content k on k.id=d.content_id
            where d.child_id=c.id and d.created_at>=w.starts and d.created_at<w.ends),'[]')
        ) order by c.created_at,c.id)
        from batal.children c left join batal.week_scores x on x.week_id=w.id and x.child_id=c.id
        where c.family_id=s.family_id and (w.id is null or x.week_id is not null)),'[]')
      ) order by w.ends desc) from w);
end $$;

revoke all on batal.weeks,batal.week_scores from public;
revoke all on function batal.week_points(uuid,timestamptz,timestamptz),batal.close_week(uuid,timestamptz,timestamptz),batal.roll_week(uuid),batal.week(uuid) from public;
do $$ declare r record; begin
  for r in select p.oid::regprocedure f from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in('set_auto_week','update_child','update_item','week_report')
  loop execute format('revoke all on function %s from public',r.f); execute format('grant execute on function %s to anon,authenticated',r.f); end loop;
end $$;

commit;
notify pgrst,'reload schema';
select 'اكتملت الدفعة الأولى' as "النتيجة";
