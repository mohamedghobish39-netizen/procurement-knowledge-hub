# تشغيل الموقع على الإنترنت (مجانًا)

## ما تم بالفعل
- مشروع Supabase مجاني اسمه `procurement-knowledge-hub` داخل منظمة ProcXpert (منطقة فرانكفورت).
- جداول التسجيل والموافقات وصلاحيات الأمان مطبقة ومختبرة (كل مستخدم يرى بياناته فقط، والمدير وحده يرى القائمة).
- الكود جاهز في مستودع git محلي، ومعه مهام مجدولة: الأخبار كل ساعتين، المصادر كل 3 ساعات، نبضة يومية لقاعدة البيانات، ونسخة احتياطية أسبوعية مشفرة.

## المطلوب منك (حوالي 10 دقائق)

### 1) إنشاء مستودع GitHub عام وفارغ
1. افتح https://github.com/new
2. الاسم: `procurement-knowledge-hub`
3. اختر **Public** (لازم عام عشان GitHub Pages يكون مجاني).
4. لا تضف README ولا أي ملف. اضغط Create repository.
5. تأكد أن تطبيق Claude على GitHub مسموح له بالمستودع: https://github.com/apps/claude/installations/select_target ثم اختر المستودع.

بعدها قل لي "عملته" وأنا أرفع الكود وأفعّل GitHub Pages والمهام المجدولة. الرابط سيكون:
`https://mohamedghobish39-netizen.github.io/procurement-knowledge-hub/`

### 2) إعدادات تسجيل الدخول في Supabase
افتح المشروع: https://supabase.com/dashboard/project/sxwfgxwqzitklpuulswo/auth/url-configuration
- **Site URL**: `https://mohamedghobish39-netizen.github.io/procurement-knowledge-hub/`
- **Redirect URLs**: أضف نفس الرابط وبعده `**` يعني: `https://mohamedghobish39-netizen.github.io/procurement-knowledge-hub/**`

### 3) البريد (مهم قبل الإعلان عن الموقع)
خدمة البريد المدمجة في Supabase المجاني ترسل عددًا قليلًا جدًا من الرسائل في الساعة، فلو سجل ناس كتير في نفس الوقت رسائل التأكيد هتتأخر.
الحل المجاني: حساب Brevo مجاني (300 رسالة يوميًا):
1. سجل في https://www.brevo.com واعمل SMTP key من إعدادات SMTP & API.
2. في Supabase: Authentication > Emails > SMTP Settings > Enable custom SMTP
   - Host: `smtp-relay.brevo.com` — Port: `587`
   - Username و Password: من صفحة SMTP في Brevo
   - Sender email: بريد مفعّل في Brevo
لا ترسل لي كلمة المرور في الشات؛ اكتبها أنت مباشرة في Supabase.

### 4) حساب المدير
بعد ما الموقع يشتغل، سجل حساب من صفحة "حسابي" وقل لي البريد اللي سجلت بيه، وأنا أجعله مدير عشان تشوف قائمة المسجلين وتنزلها CSV.

### 5) (اختياري) النسخة الاحتياطية الأسبوعية
في GitHub: Settings > Secrets and variables > Actions، أضف:
- `SUPABASE_DB_URL`: من Supabase > Connect > Session pooler (بعد ما تحط كلمة مرور قاعدة البيانات)
- `BACKUP_PASSPHRASE`: كلمة سر طويلة تحفظها عندك (من غيرها مش هتقدر تفتح النسخة)

## عن "شغال على طول"
- الموقع على GitHub Pages شغال 24 ساعة.
- قاعدة البيانات المجانية تتوقف لو مفيش نشاط 7 أيام؛ النبضة اليومية تمنع ده. لو حصل توقف، تفتحها من لوحة Supabase بضغطة والبيانات محفوظة.
- ضمان كامل بدون أي توقف + نسخ احتياطية يومية: Supabase Pro بـ 25 دولار شهريًا، وقت ما تحب.
