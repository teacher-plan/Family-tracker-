-- البطل الأسبوعي: تحديث «واحة وعّول»
-- يُلصق في Supabase > SQL Editor ويُشغَّل مرة واحدة، وتكرار تشغيله لا يضر.
-- لا يحذف ولا يغيّر أي بيانات. يضيف جدولين ودالة واحدة، ويضيف إنجازات الواحة إلى ما يقرؤه التطبيق.
begin;

-- محتوى الواحة ونقاطه: القاعدة هي التي تحدد النقاط، لا التطبيق
create table if not exists batal.content(
  id text primary key check(id ~ '^[a-z0-9-]{1,40}$'),
  title text not null,
  points int not null check(points between 1 and 50)
);
create table if not exists batal.content_done(
  child_id uuid not null references batal.children on delete cascade,
  content_id text not null references batal.content on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key(child_id,content_id)
);
alter table batal.content enable row level security;
alter table batal.content_done enable row level security;
revoke all on batal.content,batal.content_done from public;

insert into batal.content(id,title,points) values
  ('sneeze','قصة: الكيس الذي يعطس',10),
  ('letter','قصة: الرسالة التي بلا اسم',10),
  ('sandals','قصة: لغز النعال المفقودة',10),
  ('box','مغامرة: صندوق خالة سلمى',15)
on conflict(id) do update set title=excluded.title,points=excluded.points;

create or replace function batal.oasis(p_family uuid) returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('c',d.child_id,'i',d.content_id,'d',d.day) order by d.created_at),'[]')
  from batal.content_done d join batal.children c on c.id=d.child_id where c.family_id=p_family
$$;
revoke all on function batal.oasis(uuid) from public;

-- الحالة السابقة كما هي، ومعها إنجازات الواحة
do $$ begin
  if to_regprocedure('batal.state_core(batal.sessions)') is null then
    alter function batal.state(batal.sessions) rename to state_core;
  end if;
end $$;
create or replace function batal.state(s batal.sessions) returns jsonb language sql stable set search_path='' as
$$ select batal.state_core(s)||jsonb_build_object('oasis',batal.oasis(s.family_id)) $$;
revoke all on function batal.state(batal.sessions) from public;

-- الطفل ينهي قصة أو لعبة: تُضاف نقاطها مرة واحدة فقط
create or replace function public.finish_content(p_token text,p_content text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,false); k batal.content; n int;
begin
  if s.child_id is null then raise exception 'NOT_FOUND'; end if;
  select * into k from batal.content where id=p_content;
  if k.id is null then raise exception 'NOT_FOUND'; end if;
  insert into batal.content_done(child_id,content_id,day) values(s.child_id,k.id,batal.today()) on conflict do nothing;
  get diagnostics n=row_count;
  if n=1 then
    insert into batal.ledger(child_id,kind,day,points,label) values(s.child_id,'grant',batal.today(),k.points,k.title);
  end if;
  return batal.state(s);
end $$;
revoke all on function public.finish_content(text,text) from public;
grant execute on function public.finish_content(text,text) to anon,authenticated;

commit;
notify pgrst,'reload schema';
select 'تم تحديث الواحة' as "النتيجة", count(*) as "المحتوى" from batal.content;
