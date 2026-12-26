// ينسخ ملفات الموقع إلى www لتُضمَّن داخل تطبيق المتجر
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),out=path.join(__dirname,'www');
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out);
for(const f of ['index.html','config.js','privacy.html','delete-account.html','page.css','fonts','icons','oasis',...(/learn:true/.test(fs.readFileSync(path.join(root,'config.js'),'utf8'))?['learn']:[])]) fs.cpSync(path.join(root,f),path.join(out,f),{recursive:true});
if(!/url:'https:/.test(fs.readFileSync(path.join(root,'config.js'),'utf8'))) console.warn('تنبيه: config.js بلا رابط قاعدة البيانات، فلن يعمل الدخول في هذه النسخة.');
