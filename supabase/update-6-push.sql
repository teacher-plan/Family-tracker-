-- الدفعة الثانية: الإشعارات، وتسجيل إنجاز يوم سابق كُتب دون اتصال.
-- يُشغَّل بعد update-5-weeks.sql، وتكراره لا يضر. ولا يُعاد تشغيل update-2 أو update-5 بعده.
create extension if not exists pg_net;
create extension if not exists pg_cron;
begin;

alter table batal.families add column if not exists remind_hour int default 17 check(remind_hour between 6 and 22);

-- مفتاحا الإرسال تولّدهما دالة push عند أول تشغيل، ولا يخرج الخاص منهما إلا إليها
create table if not exists batal.push_config(
  one boolean primary key default true check(one),
  url text not null,
  public_key text, private_key jsonb
);
insert into batal.push_config(url) values('https://lfxzgikdqvpyvobjvlbo.supabase.co/functions/v1/push') on conflict do nothing;

-- الأجهزة التي فُعّلت فيها التنبيهات. تزول مع الجلسة عند الخروج
create table if not exists batal.push_subs(
  endpoint text primary key check(char_length(endpoint)<=1000 and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  p256dh text not null check(p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check(auth ~ '^[A-Za-z0-9_-]{22}$'),
  token_hash bytea not null references batal.sessions on delete cascade,
  family_id uuid not null references batal.families on delete cascade,
  parent boolean not null default false,
  child_id uuid references batal.children on delete cascade
);
create index if not exists push_subs_family on batal.push_subs(family_id);

-- ما ينتظر الإرسال: سطر واحد لكل طفل ونوع، حتى لا تتكرر التنبيهات
create table if not exists batal.push_queue(
  family_id uuid not null references batal.families on delete cascade,
  child_id uuid not null references batal.children on delete cascade,
  kind text not null check(kind in('claim','ask','ok','gift','remind')),
  n int not null default 1, label text, by_token bytea,
  created_at timestamptz not null default now(),
  primary key(child_id,kind)
);
alter table batal.push_config enable row level security;
alter table batal.push_subs enable row level security;
alter table batal.push_queue enable row level security;

-- كما كانت، وتحفظ صاحب العملية حتى لا يصل التنبيه إلى الجهاز نفسه
create or replace function batal.auth(p_token text,p_parent boolean) returns batal.sessions
language plpgsql security definer set search_path='' as $$
declare s batal.sessions;
begin
  update batal.sessions set last_seen=now()
   where token_hash=batal.hash(p_token) and last_seen>now()-interval '180 days' returning * into s;
  if s.token_hash is null then raise exception 'SESSION'; end if;
  if p_parent and s.role<>'parent' then raise exception 'PARENT_ONLY'; end if;
  perform set_config('batal.by',encode(s.token_hash,'hex'),true);
  perform batal.roll_week(s.family_id);
  return s;
end $$;

create or replace function batal.push_kick() returns void language sql set search_path='' as
$$ select net.http_post(url:=c.url,body:='{}'::jsonb) from batal.push_config c where c.public_key is not null $$;

-- فشل التنبيه لا يُفشل العملية نفسها أبدًا
create or replace function batal.notify(p_child uuid,p_kind text,p_label text) returns void language plpgsql security definer set search_path='' as $$
declare f uuid;
begin
  select family_id into f from batal.children where id=p_child;
  if not exists(select 1 from batal.push_subs where family_id=f and case when p_kind in('claim','ask') then parent else child_id=p_child end) then return; end if;
  insert into batal.push_queue(family_id,child_id,kind,label,by_token) values(f,p_child,p_kind,p_label,decode(nullif(current_setting('batal.by',true),''),'hex'))
    on conflict(child_id,kind) do update set n=batal.push_queue.n+1,label=excluded.label,by_token=excluded.by_token,created_at=now();
  perform batal.push_kick();
exception when others then null;
end $$;

create or replace function batal.on_mark() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='claimed' then perform batal.notify(new.child_id,'claim',null);
  elsif tg_op='UPDATE' and new.status='done' and old.status='claimed' then
    perform batal.notify(new.child_id,'ok',(select name from batal.items where id=new.item_id));
  end if;
  return null;
end $$;
create or replace trigger push_mark after insert or update on batal.marks for each row execute function batal.on_mark();

create or replace function batal.on_request() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then perform batal.notify(new.child_id,'ask',(select name from batal.items where id=new.item_id));
  elsif new.status='approved' and old.status='pending' then perform batal.notify(new.child_id,'gift',(select name from batal.items where id=new.item_id));
  end if;
  return null;
end $$;
create or replace trigger push_request after insert or update on batal.requests for each row execute function batal.on_request();

-- تذكير يومي في الساعة التي اختارها الوالد (بتوقيت مسقط): إلى جهاز الطفل، وإن لم يكن له جهاز فإلى الوالد
create or replace function batal.remind() returns void language plpgsql security definer set search_path='' as $$
begin
  insert into batal.push_queue(family_id,child_id,kind,n)
  select f.id,c.id,'remind',q.n from batal.families f join batal.children c on c.family_id=f.id
    cross join lateral (select count(*)::int n from batal.items i where i.family_id=f.id and i.active and i.kind in('default','custom')
      and i.day_of_week in('all',extract(dow from batal.today())::int::text)
      and not exists(select 1 from batal.marks m where m.child_id=c.id and m.item_id=i.id and m.day=batal.today())) q
  where f.remind_hour=extract(hour from now() at time zone 'Asia/Muscat')::int and q.n>0
    and exists(select 1 from batal.push_subs p where p.family_id=f.id and (p.parent or p.child_id=c.id))
    and exists(select 1 from batal.marks m join batal.children x on x.id=m.child_id where x.family_id=f.id and m.day>batal.today()-14)
  on conflict(child_id,kind) do update set n=excluded.n,created_at=now();
  if found then perform batal.push_kick(); end if;
end $$;

create or replace function batal.tasks_ar(n int) returns text language sql immutable set search_path='' as
$$ select case when n=1 then 'مهمة واحدة' when n=2 then 'مهمتان' when n%100 between 3 and 10 then n||' مهام' else n||' مهمة' end $$;

-- ===== لدالة الإرسال وحدها =====
create or replace function public.push_take() returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
  with q as (delete from batal.push_queue where true returning *), -- الشرط لازم: Supabase يرفض الحذف بلا where
  m as (
    select q.*,c.name,(select count(*)::int from batal.marks k where k.child_id=q.child_id and k.status='claimed' and k.day>batal.today()-8) open
    from q join batal.children c on c.id=q.child_id where q.created_at>now()-interval '3 hours'),
  t as (
    select m.*,
      case kind when 'ok' then 'أحسنت!' when 'gift' then 'مبارك!' else name end title,
      case kind
        when 'claim' then case open when 1 then 'مهمة تنتظر اعتمادك' when 2 then 'مهمتان تنتظران اعتمادك' else batal.tasks_ar(open)||' تنتظر اعتمادك' end
        when 'ask' then 'طلب مكافأة: '||label
        when 'ok' then case when n=1 then 'اعتمد الوالد «'||label||'»' else 'اعتمد الوالد ما أنجزته: '||batal.tasks_ar(n) end
        when 'gift' then 'وافق الوالد على مكافأتك «'||label||'»'
        else 'بقي من مهام اليوم: '||batal.tasks_ar(n) end body
    from m where kind<>'claim' or open>0)
  select coalesce(jsonb_agg(jsonb_build_object('endpoint',p.endpoint,'p256dh',p.p256dh,'auth',p.auth,'title',t.title,'body',t.body,'tag',t.kind||'-'||t.child_id)),'[]') into r
  from t join batal.push_subs p on p.family_id=t.family_id and p.token_hash is distinct from t.by_token
    and case when t.kind in('claim','ask') then p.parent
             when t.kind='remind' then p.child_id=t.child_id or (p.parent and not exists(select 1 from batal.push_subs x where x.child_id=t.child_id))
             else p.child_id=t.child_id end;
  return jsonb_build_object('pub',(select public_key from batal.push_config),'priv',(select private_key from batal.push_config),'jobs',r);
end $$;
create or replace function public.push_setup(p_pub text,p_priv jsonb) returns void language sql security definer set search_path='' as
$$ update batal.push_config set public_key=p_pub,private_key=p_priv where public_key is null $$;
create or replace function public.push_gone(p_endpoints text[]) returns void language sql security definer set search_path='' as
$$ delete from batal.push_subs where endpoint=any(p_endpoints) $$;

-- ===== للتطبيق =====
create or replace function public.push_on(p_token text,p_endpoint text,p_p256dh text,p_auth text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,false);
begin
  if s.role<>'parent' and s.child_id is null then raise exception 'NOT_FOUND'; end if;
  delete from batal.push_subs where endpoint=p_endpoint and token_hash<>s.token_hash;
  if (select count(*) from batal.push_subs where family_id=s.family_id and endpoint<>p_endpoint)>=20 then return jsonb_build_object('error','وصلت إلى الحد الأقصى للأجهزة'); end if;
  insert into batal.push_subs values(p_endpoint,p_p256dh,p_auth,s.token_hash,s.family_id,s.role='parent',case when s.role='child' then s.child_id end)
  on conflict(endpoint) do update set p256dh=excluded.p256dh,auth=excluded.auth,
    parent=batal.push_subs.parent or excluded.parent,child_id=coalesce(excluded.child_id,batal.push_subs.child_id);
  return batal.state(s);
end $$;
create or replace function public.push_off(p_token text,p_endpoint text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,false);
begin
  update batal.push_subs set parent=parent and s.role<>'parent',child_id=case when s.role='child' then null else child_id end where endpoint=p_endpoint and token_hash=s.token_hash;
  delete from batal.push_subs where endpoint=p_endpoint and token_hash=s.token_hash and not parent and child_id is null;
  return batal.state(s);
end $$;
create or replace function public.set_remind(p_token text,p_hour int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true);
begin
  update batal.families set remind_hour=p_hour where id=s.family_id;
  return batal.state(s);
end $$;

-- p_day: اليوم الذي أنجز فيه الطفل المهمة، إن سُجّلت دون اتصال. حتى ثلاثة أيام سابقة
drop function if exists public.claim_task(text,uuid,boolean);
create or replace function public.claim_task(p_token text,p_item uuid,p_on boolean,p_day date default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,false); d date:=coalesce(p_day,batal.today());
begin
  if s.child_id is null then raise exception 'NOT_FOUND'; end if;
  if d>batal.today() or d<batal.today()-3 then raise exception 'BAD_DAY'; end if;
  if not exists(select 1 from batal.items where id=p_item and family_id=s.family_id and active and kind in('default','custom','team')
     and day_of_week in('all',extract(dow from d)::int::text)) then raise exception 'NOT_FOUND'; end if;
  if p_on then insert into batal.marks values(s.child_id,p_item,d,'claimed') on conflict do nothing;
  else delete from batal.marks where child_id=s.child_id and item_id=p_item and day=d and status='claimed'; end if;
  return batal.state(s);
end $$;

create or replace function batal.state(s batal.sessions) returns jsonb language sql stable set search_path='' as
$$ select batal.state_core(s)||jsonb_build_object('oasis',batal.oasis(s.family_id),'week',batal.week(s.family_id),
  'push',jsonb_build_object('key',(select public_key from batal.push_config),'remind',(select remind_hour from batal.families where id=s.family_id))) $$;

revoke all on batal.push_config,batal.push_subs,batal.push_queue from public;
revoke all on all functions in schema batal from public;
do $$ declare r record; begin
  for r in select p.oid::regprocedure f,p.proname in('push_take','push_setup','push_gone') server from pg_proc p where p.pronamespace='public'::regnamespace
    and p.proname in('push_on','push_off','set_remind','claim_task','push_take','push_setup','push_gone')
  loop
    execute format('revoke all on function %s from public,anon,authenticated',r.f);
    execute format('grant execute on function %s to %s',r.f,case when r.server then 'service_role' else 'anon,authenticated' end);
  end loop;
end $$;

commit;
select cron.schedule('batal-remind','0 * * * *','select batal.remind()');
notify pgrst,'reload schema';
select 'اكتملت الدفعة الثانية' as "النتيجة";
