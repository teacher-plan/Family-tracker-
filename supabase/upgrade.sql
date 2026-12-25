-- البطل الأسبوعي: ترقية المشروع القديم إلى النظام الجديد مع نقل البيانات
-- يُلصق كاملًا في Supabase > SQL Editor داخل المشروع القديم، ويُشغَّل مرة واحدة.
--
-- * لا يحذف شيئًا: تنتقل الجداول القديمة كما هي إلى مخطط batal_old المغلق عن الإنترنت.
-- * ينقل العائلات بكلمات مرورها، والأطفال، والمهام، والسلوكيات، وسجل الإنجازات والمكافآت.
-- * إن حدث أي خطأ يتراجع كل شيء وتبقى القاعدة كما كانت.
-- * النتيجة في الأسفل جدول برمز الوالد ورمز الاستعادة لكل عائلة. لا يظهر إلا مرة واحدة، فاحفظه.
--
-- بعد تشغيله يتوقف الموقع القديم عن الدخول حتى تُنشر النسخة الجديدة.

begin;

-- ===== 1) أرشفة القديم =====
create schema batal_old;
revoke all on schema batal_old from public;
do $$ declare t text; f record; begin
  foreach t in array array['families','children','default_tasks','custom_tasks','default_penalties','team_tasks','progress','penalty_logs','team_progress','bonus_logs'] loop
    execute format('alter table public.%I set schema batal_old',t);
  end loop;
  for f in select p.oid::regprocedure s from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in('register_family','login_family') loop
    execute format('alter function %s set schema batal_old',f.s);
  end loop;
  -- كانت فارغة عند إعداد هذا الملف، فإن لم تعد كذلك فالتوقف أسلم من إغفالها
  if exists(select 1 from batal_old.team_tasks) or exists(select 1 from batal_old.team_progress) or exists(select 1 from batal_old.penalty_logs) then
    raise exception 'توجد بيانات جديدة في المهام الجماعية أو السلوكيات، يلزم تحديث ملف الترقية';
  end if;
end $$;

-- ===== 2) النظام الجديد (مطابق لملف schema.sql) =====
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema batal;
revoke all on schema batal from public;

-- ===== الجداول =====
create table batal.families(
  id uuid primary key default gen_random_uuid(),
  name text not null check(char_length(name) between 2 and 60),
  password_hash text not null,
  pin_hash text not null,
  week_start timestamptz not null default now(),
  pass_fails int not null default 0, pass_lock timestamptz,
  pin_fails int not null default 0, pin_lock timestamptz,
  recovery_hash bytea not null,
  rec_fails int not null default 0, rec_lock timestamptz,
  created_at timestamptz not null default now()
);
create unique index families_name on batal.families(lower(name));

create table batal.children(
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references batal.families on delete cascade,
  name text not null check(char_length(name) between 1 and 40),
  age int check(age between 1 and 18),
  avatar_idx int not null default 0 check(avatar_idx between 0 and 50),
  photo_url text check(char_length(photo_url)<60000 and photo_url ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$'),
  goal text check(char_length(goal)<=120),
  created_at timestamptz not null default now()
);
create index on batal.children(family_id);

create table batal.sessions(
  token_hash bytea primary key,
  family_id uuid not null references batal.families on delete cascade,
  role text not null default 'child' check(role in('child','parent')),
  child_id uuid references batal.children on delete cascade,
  last_seen timestamptz not null default now()
);
create index on batal.sessions(family_id);

-- المهام الثابتة والمخصصة والجماعية والسلوكيات والمكافآت
create table batal.items(
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references batal.families on delete cascade,
  kind text not null check(kind in('default','custom','team','penalty','reward')),
  icon text not null default '⭐' check(char_length(icon)<=16),
  name text not null check(char_length(name) between 1 and 80),
  points int not null check(points between 1 and 1000),
  time_label text check(char_length(time_label)<=40),
  day_of_week text not null default 'all' check(day_of_week in('all','0','1','2','3','4','5','6')),
  active boolean not null default true,
  created_at timestamptz not null default clock_timestamp()
);
create index on batal.items(family_id);

-- حالة كل بند لكل طفل في كل يوم
create table batal.marks(
  child_id uuid not null references batal.children on delete cascade,
  item_id uuid not null references batal.items on delete cascade,
  day date not null,
  status text not null check(status in('claimed','done','failed')),
  primary key(child_id,item_id,day)
);

-- سجل النقاط: منه وحده تُحسب نقاط الأسبوع والرصيد
create table batal.ledger(
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references batal.children on delete cascade,
  kind text not null check(kind in('task','penalty','grant','deduct','reward')),
  item_id uuid references batal.items on delete cascade,
  day date not null,
  points int not null,
  label text,
  created_at timestamptz not null default now()
);
create index on batal.ledger(child_id);
create unique index ledger_mark on batal.ledger(child_id,item_id,day) where kind in('task','penalty');

create table batal.requests(
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references batal.children on delete cascade,
  item_id uuid not null references batal.items on delete cascade,
  ledger_id uuid references batal.ledger on delete set null,
  points int not null,
  status text not null default 'pending' check(status in('pending','approved','declined')),
  created_at timestamptz not null default now()
);
create index on batal.requests(child_id);

alter table batal.families enable row level security;
alter table batal.children enable row level security;
alter table batal.sessions enable row level security;
alter table batal.items enable row level security;
alter table batal.marks enable row level security;
alter table batal.ledger enable row level security;
alter table batal.requests enable row level security;

-- ===== دوال داخلية =====
create function batal.today() returns date language sql stable set search_path='' as
$$ select (now() at time zone 'Asia/Muscat')::date $$;

create function batal.hash(p text) returns bytea language sql immutable set search_path='' as
$$ select sha256(convert_to(coalesce(p,''),'UTF8')) $$;

-- رمز استعادة عشوائي (60 بت) بحروف لا تلتبس قراءتها
create function batal.new_code() returns text language plpgsql volatile set search_path='' as $$
declare b bytea:=extensions.gen_random_bytes(12); r text:='';
begin
  for i in 0..11 loop
    r:=r||substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789',(get_byte(b,i)%32)+1,1);
    if i in(3,7) then r:=r||'-'; end if;
  end loop;
  return r;
end $$;

create function batal.code_hash(p text) returns bytea language sql immutable set search_path='' as
$$ select batal.hash(upper(regexp_replace(coalesce(p,''),'[^A-Za-z0-9]','','g'))) $$;

-- يرجع الجلسة أو يوقف التنفيذ. p_parent: العملية للوالد فقط
create function batal.auth(p_token text,p_parent boolean) returns batal.sessions
language plpgsql security definer set search_path='' as $$
declare s batal.sessions;
begin
  update batal.sessions set last_seen=now()
   where token_hash=batal.hash(p_token) and last_seen>now()-interval '180 days' returning * into s;
  if s.token_hash is null then raise exception 'SESSION'; end if;
  if p_parent and s.role<>'parent' then raise exception 'PARENT_ONLY'; end if;
  return s;
end $$;

create function batal.need_child(p_family uuid,p_child uuid) returns void
language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from batal.children where id=p_child and family_id=p_family) then raise exception 'NOT_FOUND'; end if;
end $$;

create function batal.balance(p_child uuid) returns int language sql stable set search_path='' as
$$ select greatest(0,coalesce(sum(points),0))::int from batal.ledger where child_id=p_child and kind in('task','grant','reward') $$;

create function batal.state(s batal.sessions) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'family',(select jsonb_build_object('id',f.id,'name',f.name) from batal.families f where f.id=s.family_id),
    'role',s.role,'child_id',s.child_id,'today',batal.today(),
    'children',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'age',c.age,'avatar_idx',c.avatar_idx,'photo_url',c.photo_url,'goal',c.goal,
        'balance',batal.balance(c.id),
        'points',(select greatest(0,coalesce(sum(l.points),0)) from batal.ledger l join batal.families f on f.id=c.family_id
                  where l.child_id=c.id and l.kind<>'reward' and l.created_at>=f.week_start)) order by c.created_at,c.id)
      from batal.children c where c.family_id=s.family_id),'[]'),
    'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'icon',i.icon,'name',i.name,'points',i.points,'time_label',i.time_label,'day_of_week',i.day_of_week) order by i.created_at,i.id)
      from batal.items i where i.family_id=s.family_id and i.active),'[]'),
    'marks',coalesce((select jsonb_agg(jsonb_build_object('c',m.child_id,'i',m.item_id,'d',m.day,'s',m.status))
      from batal.marks m join batal.children c on c.id=m.child_id where c.family_id=s.family_id and m.day>batal.today()-32),'[]'),
    'logs',coalesce((select jsonb_agg(jsonb_build_object('child_id',l.child_id,'type',l.kind,'points',abs(l.points),'reason',l.label,'date',l.day) order by l.created_at)
      from batal.ledger l join batal.children c on c.id=l.child_id where c.family_id=s.family_id and l.kind in('grant','deduct') and l.day>batal.today()-8),'[]'),
    'requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'child_id',r.child_id,'item_id',r.item_id,'icon',i.icon,'name',i.name,'points',r.points,'status',r.status) order by r.created_at)
      from batal.requests r join batal.children c on c.id=r.child_id join batal.items i on i.id=r.item_id
      where c.family_id=s.family_id and (r.status='pending' or r.created_at>now()-interval '7 days')),'[]'));
$$;

-- ===== الدوال العامة: الدخول =====
create function public.register_family(p_name text,p_password text,p_pin text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare fid uuid; t text:=encode(extensions.gen_random_bytes(32),'hex'); code text:=batal.new_code(); n text:=regexp_replace(btrim(coalesce(p_name,'')),'\s+',' ','g');
begin
  if char_length(n) not between 2 and 60 then return jsonb_build_object('error','أدخل اسم العائلة'); end if;
  if char_length(coalesce(p_password,'')) not between 6 and 72 then return jsonb_build_object('error','كلمة المرور 6 أحرف على الأقل'); end if;
  if coalesce(p_pin,'') !~ '^[0-9]{4}$' then return jsonb_build_object('error','رمز الوالد 4 أرقام'); end if;
  insert into batal.families(name,password_hash,pin_hash,recovery_hash)
    values(n,extensions.crypt(p_password,extensions.gen_salt('bf',8)),extensions.crypt(p_pin,extensions.gen_salt('bf',8)),batal.code_hash(code))
    on conflict do nothing returning id into fid;
  if fid is null then return jsonb_build_object('error','هذا الاسم مستخدم، جرّب اسمًا آخر'); end if;
  insert into batal.sessions(token_hash,family_id,role) values(batal.hash(t),fid,'parent');
  -- بداية جاهزة يعدّلها الوالد كما يشاء
  insert into batal.items(family_id,kind,icon,name,points,time_label) values
    (fid,'default','🙏','الصلاة في وقتها',10,null),(fid,'default','🛏️','ترتيب السرير',5,'صباحًا'),
    (fid,'default','📝','حل الواجبات',10,'بعد العصر'),(fid,'default','📖','قراءة 10 صفحات',5,null),
    (fid,'team','🧹','ترتيب غرفة الجلوس',10,null),
    (fid,'penalty','📱','تجاوز وقت الشاشة',5,null),(fid,'penalty','🗣️','رفع الصوت',5,null),
    (fid,'reward','🎮','نصف ساعة لعب إضافية',50,null),(fid,'reward','🍽️','أختار عشاء الليلة',100,null),(fid,'reward','📚','كتاب قصص جديد',250,null);
  return jsonb_build_object('token',t,'recovery',code);
end $$;

-- نسيان كلمة المرور أو رمز الوالد: رمز الاستعادة يغيّرهما معًا، ويُستبدل بعد استعماله
create function public.recover_family(p_name text,p_code text,p_password text,p_pin text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare f batal.families; t text:=encode(extensions.gen_random_bytes(32),'hex'); code text:=batal.new_code();
begin
  if char_length(coalesce(p_password,'')) not between 6 and 72 then return jsonb_build_object('error','كلمة المرور 6 أحرف على الأقل'); end if;
  if coalesce(p_pin,'') !~ '^[0-9]{4}$' then return jsonb_build_object('error','رمز الوالد 4 أرقام'); end if;
  select * into f from batal.families where lower(name)=lower(regexp_replace(btrim(coalesce(p_name,'')),'\s+',' ','g')) for update;
  if f.id is null then return jsonb_build_object('error','اسم العائلة أو رمز الاستعادة غير صحيح'); end if;
  if f.rec_lock>now() then return jsonb_build_object('error','محاولات كثيرة، جرّب بعد 10 دقائق'); end if;
  if f.recovery_hash<>batal.code_hash(p_code) then
    update batal.families set rec_fails=case when rec_fails>=9 then 0 else rec_fails+1 end,
      rec_lock=case when rec_fails>=9 then now()+interval '10 minutes' end where id=f.id;
    return jsonb_build_object('error','اسم العائلة أو رمز الاستعادة غير صحيح');
  end if;
  update batal.families set password_hash=extensions.crypt(p_password,extensions.gen_salt('bf',8)),pin_hash=extensions.crypt(p_pin,extensions.gen_salt('bf',8)),
    recovery_hash=batal.code_hash(code),pass_fails=0,pass_lock=null,pin_fails=0,pin_lock=null,rec_fails=0,rec_lock=null where id=f.id;
  delete from batal.sessions where family_id=f.id; -- خروج كل الأجهزة
  insert into batal.sessions(token_hash,family_id,role) values(batal.hash(t),f.id,'parent');
  return jsonb_build_object('token',t,'recovery',code);
end $$;

-- الدخول بكلمة المرور يفتح جلسة طفل، ورمز الوالد يرفعها إلى جلسة والد
create function public.login_family(p_name text,p_password text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare f batal.families; t text:=encode(extensions.gen_random_bytes(32),'hex');
begin
  select * into f from batal.families where lower(name)=lower(regexp_replace(btrim(coalesce(p_name,'')),'\s+',' ','g')) for update;
  if f.id is null then return jsonb_build_object('error','اسم العائلة أو كلمة المرور غير صحيحة'); end if;
  if f.pass_lock>now() then return jsonb_build_object('error','محاولات كثيرة، جرّب بعد 10 دقائق'); end if;
  if extensions.crypt(coalesce(p_password,''),f.password_hash)<>f.password_hash then
    update batal.families set pass_fails=case when pass_fails>=9 then 0 else pass_fails+1 end,
      pass_lock=case when pass_fails>=9 then now()+interval '10 minutes' end where id=f.id;
    return jsonb_build_object('error','اسم العائلة أو كلمة المرور غير صحيحة');
  end if;
  update batal.families set pass_fails=0,pass_lock=null where id=f.id;
  delete from batal.sessions where family_id=f.id and last_seen<now()-interval '180 days';
  insert into batal.sessions(token_hash,family_id) values(batal.hash(t),f.id);
  return jsonb_build_object('token',t);
end $$;

create function public.enter_parent(p_token text,p_pin text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,false); f batal.families;
begin
  select * into f from batal.families where id=s.family_id for update;
  if f.pin_lock>now() then return jsonb_build_object('error','محاولات كثيرة، جرّب بعد 10 دقائق'); end if;
  if extensions.crypt(coalesce(p_pin,''),f.pin_hash)<>f.pin_hash then
    update batal.families set pin_fails=case when pin_fails>=4 then 0 else pin_fails+1 end,
      pin_lock=case when pin_fails>=4 then now()+interval '10 minutes' end where id=f.id;
    return jsonb_build_object('error','رمز الوالد غير صحيح');
  end if;
  update batal.families set pin_fails=0,pin_lock=null where id=f.id;
  update batal.sessions set role='parent',child_id=null where token_hash=s.token_hash returning * into s;
  return batal.state(s);
end $$;

-- الوالد يسلّم الجهاز لأي طفل، أما جلسة الطفل فتختار اسمها مرة واحدة
create function public.enter_child(p_token text,p_child uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,false);
begin
  perform batal.need_child(s.family_id,p_child);
  if s.role='child' and s.child_id is not null and s.child_id<>p_child then raise exception 'PARENT_ONLY'; end if;
  update batal.sessions set role='child',child_id=p_child where token_hash=s.token_hash returning * into s;
  return batal.state(s);
end $$;

create function public.get_state(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin return batal.state(batal.auth(p_token,false)); end $$;

create function public.logout_family(p_token text) returns void
language sql security definer set search_path='' as
$$ delete from batal.sessions where token_hash=batal.hash(p_token) $$;

create function public.set_pin(p_token text,p_pin text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true);
begin
  if coalesce(p_pin,'') !~ '^[0-9]{4}$' then return jsonb_build_object('error','رمز الوالد 4 أرقام'); end if;
  update batal.families set pin_hash=extensions.crypt(p_pin,extensions.gen_salt('bf',8)),pin_fails=0,pin_lock=null where id=s.family_id;
  return batal.state(s);
end $$;

create function public.new_recovery(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true); code text:=batal.new_code();
begin
  update batal.families set recovery_hash=batal.code_hash(code),rec_fails=0,rec_lock=null where id=s.family_id;
  return jsonb_build_object('recovery',code);
end $$;

create function public.delete_family(p_token text,p_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true); n int;
begin
  delete from batal.families where id=s.family_id and lower(name)=lower(btrim(p_name)); get diagnostics n=row_count;
  if n=0 then return jsonb_build_object('error','اسم العائلة غير مطابق'); end if;
  return jsonb_build_object('deleted',true);
end $$;

-- ===== الدوال العامة: الوالد =====
create function public.add_child(p_token text,p_name text,p_age int,p_avatar int,p_photo text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true);
begin
  if (select count(*) from batal.children where family_id=s.family_id)>=15 then return jsonb_build_object('error','الحد الأقصى 15 طفلًا'); end if;
  insert into batal.children(family_id,name,age,avatar_idx,photo_url) values(s.family_id,btrim(p_name),p_age,coalesce(p_avatar,0),p_photo);
  return batal.state(s);
end $$;

create function public.delete_child(p_token text,p_child uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true);
begin
  delete from batal.children where id=p_child and family_id=s.family_id;
  return batal.state(s);
end $$;

create function public.set_goal(p_token text,p_child uuid,p_goal text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true);
begin
  update batal.children set goal=nullif(btrim(p_goal),'') where id=p_child and family_id=s.family_id;
  return batal.state(s);
end $$;

create function public.add_item(p_token text,p_kind text,p_icon text,p_name text,p_points int,p_time text,p_day text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true);
begin
  if (select count(*) from batal.items where family_id=s.family_id and active)>=200 then return jsonb_build_object('error','وصلت إلى الحد الأقصى'); end if;
  insert into batal.items(family_id,kind,icon,name,points,time_label,day_of_week)
    values(s.family_id,p_kind,p_icon,btrim(p_name),p_points,nullif(btrim(p_time),''),coalesce(p_day,'all'));
  return batal.state(s);
end $$;

-- إخفاء لا حذف، حتى تبقى النقاط المكتسبة منه
create function public.remove_item(p_token text,p_item uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true);
begin
  update batal.items set active=false where id=p_item and family_id=s.family_id;
  return batal.state(s);
end $$;

-- p_status: done أو failed، أو null للتراجع
create function public.set_mark(p_token text,p_child uuid,p_item uuid,p_day date,p_status text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true); i batal.items;
begin
  perform batal.need_child(s.family_id,p_child);
  select * into i from batal.items where id=p_item and family_id=s.family_id and active and kind<>'reward';
  if i.id is null then raise exception 'NOT_FOUND'; end if;
  if p_day is null or abs(p_day-batal.today())>7 then raise exception 'BAD_DAY'; end if;
  if p_status is not null and p_status not in('done','failed') then raise exception 'BAD_STATUS'; end if;
  if p_status is null then delete from batal.marks where child_id=p_child and item_id=p_item and day=p_day;
  else insert into batal.marks values(p_child,p_item,p_day,p_status) on conflict(child_id,item_id,day) do update set status=excluded.status; end if;
  if p_status='done' then
    insert into batal.ledger(child_id,kind,item_id,day,points) values(p_child,case when i.kind='penalty' then 'penalty' else 'task' end,p_item,p_day,
      case when i.kind='penalty' then -i.points else i.points end) on conflict do nothing;
  else delete from batal.ledger where child_id=p_child and item_id=p_item and day=p_day and kind in('task','penalty'); end if;
  return batal.state(s);
end $$;

create function public.adjust_points(p_token text,p_child uuid,p_points int,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true);
begin
  perform batal.need_child(s.family_id,p_child);
  if p_points is null or p_points=0 or abs(p_points)>30 then raise exception 'BAD_POINTS'; end if;
  insert into batal.ledger(child_id,kind,day,points,label) values(p_child,case when p_points>0 then 'grant' else 'deduct' end,batal.today(),p_points,left(btrim(p_reason),120));
  return batal.state(s);
end $$;

create function public.resolve_reward(p_token text,p_request uuid,p_ok boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true); l uuid;
begin
  update batal.requests r set status=case when p_ok then 'approved' else 'declined' end
    from batal.children c where r.id=p_request and r.status='pending' and c.id=r.child_id and c.family_id=s.family_id returning r.ledger_id into l;
  if not p_ok then delete from batal.ledger where id=l; end if;
  return batal.state(s);
end $$;

create function public.new_week(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,true);
begin
  update batal.families set week_start=now() where id=s.family_id;
  return batal.state(s);
end $$;

-- ===== الدوال العامة: الطفل =====
create function public.claim_task(p_token text,p_item uuid,p_on boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,false); d date:=batal.today();
begin
  if s.child_id is null then raise exception 'NOT_FOUND'; end if;
  if not exists(select 1 from batal.items where id=p_item and family_id=s.family_id and active and kind in('default','custom','team')
     and day_of_week in('all',extract(dow from d)::int::text)) then raise exception 'NOT_FOUND'; end if;
  if p_on then insert into batal.marks values(s.child_id,p_item,d,'claimed') on conflict do nothing;
  else delete from batal.marks where child_id=s.child_id and item_id=p_item and day=d and status='claimed'; end if;
  return batal.state(s);
end $$;

create function public.request_reward(p_token text,p_item uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s batal.sessions:=batal.auth(p_token,false); cost int; l uuid;
begin
  if s.child_id is null then raise exception 'NOT_FOUND'; end if;
  perform 1 from batal.children where id=s.child_id for update; -- يمنع صرف الرصيد مرتين
  select points into cost from batal.items where id=p_item and family_id=s.family_id and active and kind='reward';
  if cost is null then raise exception 'NOT_FOUND'; end if;
  if exists(select 1 from batal.requests where child_id=s.child_id and item_id=p_item and status='pending') then return batal.state(s); end if;
  if batal.balance(s.child_id)<cost then return jsonb_build_object('error','رصيدك لا يكفي بعد'); end if;
  insert into batal.ledger(child_id,kind,item_id,day,points) values(s.child_id,'reward',p_item,batal.today(),-cost) returning id into l;
  insert into batal.requests(child_id,item_id,ledger_id,points) values(s.child_id,p_item,l,cost);
  return batal.state(s);
end $$;

-- ===== الصلاحيات =====
revoke all on all tables in schema batal from public;
revoke all on all functions in schema batal from public;
do $$ declare r record; begin
  for r in select p.oid::regprocedure f from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
   ('register_family','recover_family','new_recovery','login_family','enter_parent','enter_child','get_state','logout_family','set_pin','delete_family','add_child','delete_child','set_goal','add_item','remove_item','set_mark','adjust_points','resolve_reward','new_week','claim_task','request_reward')
  loop execute format('revoke all on function %s from public',r.f); execute format('grant execute on function %s to anon,authenticated',r.f); end loop;
end $$;

-- ===== 3) نقل البيانات =====
do $$ declare f record; pin text; code text; codes jsonb:='[]'; begin
  for f in select * from batal_old.families order by created_at loop
    pin:=lpad(((get_byte(b,0)*65536+get_byte(b,1)*256+get_byte(b,2))%10000)::text,4,'0') from (select extensions.gen_random_bytes(3) b) x;
    code:=batal.new_code();
    insert into batal.families(id,name,password_hash,pin_hash,recovery_hash,created_at)
      values(f.id,regexp_replace(btrim(f.name),'\s+',' ','g'),f.password_hash,extensions.crypt(pin,extensions.gen_salt('bf',8)),batal.code_hash(code),f.created_at);
    insert into batal.items(family_id,kind,icon,name,points) values
      (f.id,'reward','🎮','نصف ساعة لعب إضافية',50),(f.id,'reward','🍽️','أختار عشاء الليلة',100),(f.id,'reward','📚','كتاب قصص جديد',250);
    codes:=codes||jsonb_build_object('n',f.name,'p',pin,'c',code);
  end loop;
  perform set_config('batal.codes',codes::text,false);
end $$;

-- الصور الأصلية الكبيرة جدًا تبقى في الأرشيف، ويظهر بدلها الرسم الكرتوني
insert into batal.children(id,family_id,name,age,avatar_idx,photo_url,goal,created_at)
  select id,family_id,left(btrim(name),40),case when age between 1 and 18 then age end,least(50,greatest(0,coalesce(avatar_idx,0))),
    case when length(photo_url)<60000 and photo_url ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then photo_url end,
    left(nullif(btrim(goal),''),120),created_at+coalesce(sort_order,0)*interval '1 microsecond' from batal_old.children;

insert into batal.items(id,family_id,kind,icon,name,points,time_label,day_of_week,created_at)
  select id,family_id,'default',icon,left(btrim(name),80),points,left(nullif(btrim(time_label),''),40),'all',created_at+coalesce(sort_order,0)*interval '1 microsecond' from batal_old.default_tasks
  union all select id,family_id,'custom',icon,left(btrim(name),80),points,null,coalesce(day_of_week::text,'all'),created_at from batal_old.custom_tasks
  union all select id,family_id,'penalty',icon,left(btrim(name),80),points,null,'all',created_at from batal_old.default_penalties;

insert into batal.marks(child_id,item_id,day,status)
  select p.child_id,p.task_id,p.date::date,p.status from batal_old.progress p join batal.items i on i.id=p.task_id where p.status in('done','failed') on conflict do nothing;
insert into batal.ledger(child_id,kind,item_id,day,points,created_at)
  select p.child_id,'task',p.task_id,p.date::date,i.points,p.created_at from batal_old.progress p join batal.items i on i.id=p.task_id where p.status='done' on conflict do nothing;
insert into batal.ledger(child_id,kind,day,points,label,created_at)
  select child_id,type,date::date,case type when 'deduct' then -abs(points) else abs(points) end,left(reason,120),created_at from batal_old.bonus_logs where type in('grant','deduct') and points<>0;

commit;
notify pgrst,'reload schema';

select x->>'n' as "العائلة", x->>'p' as "رمز الوالد", x->>'c' as "رمز الاستعادة",
  (select count(*) from batal.children c join batal.families f on f.id=c.family_id where f.name=regexp_replace(btrim(x->>'n'),'\s+',' ','g')) as "الأطفال"
from jsonb_array_elements(current_setting('batal.codes')::jsonb) x;
