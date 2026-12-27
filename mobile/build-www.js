// ينسخ ملفات الموقع إلى www لتُضمَّن داخل تطبيق المتجر
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),out=path.join(__dirname,'www');
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out);
for(const f of ['index.html','config.js','privacy.html','delete-account.html','page.css','fonts','icons','oasis',...(/learn:true/.test(fs.readFileSync(path.join(root,'config.js'),'utf8'))?['learn']:[])]) fs.cpSync(path.join(root,f),path.join(out,f),{recursive:true});
// وجود ملف Firebase يفعّل التنبيهات في هذه النسخة
if(fs.existsSync(path.join(__dirname,'android/app/google-services.json'))) fs.appendFileSync(path.join(out,'config.js'),'\nBATAL.fcm=true;\n');
else console.warn('تنبيه: لا يوجد google-services.json، فستُبنى النسخة بلا تنبيهات.');
if(!/url:'https:/.test(fs.readFileSync(path.join(root,'config.js'),'utf8'))) console.warn('تنبيه: config.js بلا رابط قاعدة البيانات، فلن يعمل الدخول في هذه النسخة.');
