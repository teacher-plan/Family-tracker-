# بيانات متجر Google Play

المعرّف الدائم للتطبيق: `io.github.teacherplan.batal` (لا يمكن تغييره بعد أول رفع)

## العربية (الافتراضية)
**الاسم:** البطل الأسبوعي: مهام العائلة

**وصف قصير:** حوّل مهام الأطفال إلى رحلة قافلة، وكل أسبوع بطل جديد

**الوصف:**
البطل الأسبوعي يحوّل مهام البيت إلى رحلة تقطعها العائلة معًا. كل مهمة ينجزها طفلك تقرّب القافلة من قمة الجبل الأخضر.

للأطفال
• شاشة بسيطة بمهام اليوم وزر «أنجزتها!»
• نقاط ومستويات واحتفال عند كل إنجاز
• سوق مكافآت يصرفون فيه رصيدهم

للوالدين
• لا تُحتسب مهمة إلا بعد اعتمادك
• مكافآت تختارها أنت وتحدد سعرها
• مهام ثابتة ويومية ومهام فريق لكل الإخوة
• رمز خاص يمنع الأطفال من تعديل النقاط
• تسليم الجوال للطفل والعودة برمزك

خصوصية عائلتك
• بلا إعلانات وبلا تتبع
• لا نطلب بريدًا ولا رقم هاتف
• يكفي لقب وصورة كرتونية لكل طفل
• حذف الحساب وكل بياناته متى شئت

## English
**Title:** Weekly Hero: Family Chores

**Short description:** Turn kids' chores into a caravan journey with a new hero every week

**Full description:**
Weekly Hero turns household chores into a journey the whole family makes together. Every task your child finishes brings the caravan closer to the top of the Green Mountain. The app is in Arabic.

For kids
• A simple screen with today's tasks and an "I did it!" button
• Points, levels and a celebration for every achievement
• A reward store to spend their balance

For parents
• Nothing counts until you approve it
• Rewards you choose, at prices you set
• Fixed, daily and team tasks
• A private PIN keeps points safe

Your family's privacy
• No ads and no tracking
• No email or phone number needed
• A nickname and a cartoon avatar are enough
• Delete the account and all its data at any time

# إجابات Play Console (مسودة للمراجعة)

| القسم | الإجابة |
|---|---|
| الفئة | تربية الأطفال (Parenting) |
| الجمهور المستهدف | 6-8، 9-12، 13-15، 18 فما فوق |
| الإعلانات | لا |
| مشتريات داخل التطبيق | لا |
| معرّف الإعلانات | غير مستخدم |
| سياسة الخصوصية | https://teacher-plan.github.io/Family-tracker-/privacy.html |
| رابط حذف الحساب | https://teacher-plan.github.io/Family-tracker-/delete-account.html |
| الوصول إلى التطبيق | يلزم دخول: أنشئ عائلة تجريبية واكتب اسمها وكلمة مرورها ورمزها للمراجعين |

لأن الأطفال ضمن الجمهور، يخضع التطبيق لسياسة العائلات في Google Play.

## أمان البيانات
- تُجمع بيانات: نعم. مشفّرة أثناء النقل: نعم. يمكن طلب حذفها: نعم.
- تُشارك مع أطراف أخرى: لا. Supabase مزوّد خدمة يعالجها نيابة عنا.
- **الاسم** (العائلة، والطفل أو لقبه): مطلوب، لوظائف التطبيق وإدارة الحساب.
- **معلومات شخصية أخرى** (العمر): اختياري، لوظائف التطبيق.
- **الصور** (صورة الطفل): اختياري، لوظائف التطبيق.
- **محتوى آخر من إنشاء المستخدم** (المهام والأهداف والمكافآت): مطلوب، لوظائف التطبيق.
- الموقع وجهات الاتصال والمعرّفات والتحليلات: لا تُجمع.

# بناء نسخة جديدة
1. ارفع `versionCode` في `android/app/build.gradle`.
2. داخل `mobile`: ‏`npm ci` ثم `npm run sync`.
3. داخل `mobile/android`: ‏`./gradlew bundleRelease` مع وجود `keystore.properties` في `mobile`.
4. الملف الناتج: `android/app/build/outputs/bundle/release/app-release.aab`
