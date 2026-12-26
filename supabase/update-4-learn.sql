-- إضافة درسي الوضوء والصلاة إلى قسم «تعلّم». يُشغَّل بعد update-2-oasis.sql، وتكراره لا يضر.
insert into batal.content(id,title,points) values('wudu','درس الوضوء',15),('salah','درس الصلاة',15)
on conflict(id) do update set title=excluded.title,points=excluded.points;
select 'أضيف الدرسان' as "النتيجة", count(*) as "المحتوى" from batal.content;
