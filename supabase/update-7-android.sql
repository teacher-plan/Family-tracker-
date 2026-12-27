-- تنبيهات تطبيق أندرويد: يُقبل عنوان جهاز من Firebase، بصيغة fcm:… وبلا مفتاحي تشفير.
-- يُشغَّل بعد update-6-push.sql، وتكراره لا يضر.
begin;
alter table batal.push_subs alter column p256dh drop not null, alter column auth drop not null;
alter table batal.push_subs drop constraint if exists push_subs_endpoint_check, drop constraint if exists push_subs_keys_check;
alter table batal.push_subs
  add constraint push_subs_endpoint_check check(char_length(endpoint)<=1000 and (endpoint ~ '^fcm:[A-Za-z0-9_:-]{20,}$'
    or endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/')),
  add constraint push_subs_keys_check check((endpoint like 'fcm:%')=(p256dh is null) and (p256dh is null)=(auth is null));
commit;
select 'اكتمل دعم تنبيهات أندرويد' as "النتيجة";
