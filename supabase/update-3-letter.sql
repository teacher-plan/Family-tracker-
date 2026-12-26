-- إضافة قصة «الرسالة التي بلا اسم» إلى الواحة. لمن شغّل update-2-oasis.sql قبل إضافتها، وتكراره لا يضر.
insert into batal.content(id,title,points) values('letter','قصة: الرسالة التي بلا اسم',10)
on conflict(id) do update set title=excluded.title,points=excluded.points;
select 'أضيفت القصة' as "النتيجة", count(*) as "المحتوى" from batal.content;
