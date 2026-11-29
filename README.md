# نظام إدارة الموارد البشرية (HR)

نظام إدارة الموظفين والحضور والانصراف والإجازات والرواتب، مبني باستخدام React وTypeScript وSupabase.

## رابط التطبيق

https://weedinginvite9-cloud.github.io/HR/

## إعدادات Supabase المطلوبة للإنتاج

من لوحة المشروع **Authentication → URL Configuration** اضبط:

- **Site URL:** `https://weedinginvite9-cloud.github.io/HR/`
- **Redirect URLs:** أضف الرابط نفسه كما هو: `https://weedinginvite9-cloud.github.io/HR/`

يستخدم التطبيق هذا العنوان لتوجيه رسائل تأكيد البريد الإلكتروني وإعادة تعيين كلمة المرور إلى مسار GitHub Pages الصحيح. يجب أن يكون العنوان موجودًا في قائمة Redirect URLs المسموح بها.

من **Authentication → Providers → Email** راجع إعدادات قوة كلمة المرور. حماية كلمات المرور المسرّبة (Leaked Password Protection) متاحة في خطة Pro وما فوق؛ فعّلها إذا كانت خطتك تدعمها.

## إعداد البريد الإلكتروني

تستخدم Edge Functions التالية خدمة Resend:

- `send-employee-invitation`
- `send-leave-email`

أضف الأسرار من إعدادات Supabase Edge Functions، ولا تحفظها في GitHub أو داخل ملفات الواجهة:

- `RESEND_API_KEY`
- `MAIL_FROM` (عنوان إرسال موثّق لدى Resend)
- `APP_URL` (اختياري، والقيمة الإنتاجية هي رابط التطبيق أعلاه)

تأكد من أن الدالتين منشورتان مع تفعيل التحقق من JWT.

## إعدادات قاعدة البيانات والأمان

- جميع جداول `public` مفعّل عليها RLS.
- ملفات الشهادات الطبية محفوظة في bucket خاص باسم `medical-certificates`.
- يسمح bucket بملفات PDF وJPEG وPNG حتى 5 ميجابايت.
- سياسات قاعدة البيانات تقيّد الملفات بصاحب الطلب أو HR.
- ملفات الترحيل (migrations) موجودة في مجلد `migrations/`، وسجل قاعدة البيانات يتتبع عمليات الترحيل المطبقة.
- لا تمنح أي مستخدم صلاحية `service_role` ولا تضع مفتاحها في كود الواجهة.

## النشر

كل دفع إلى فرع `main` يشغّل GitHub Actions لبناء التطبيق ونشر مجلد `dist` على GitHub Pages. مسار Vite الأساسي مضبوط على `/HR/`، فلا تغيّره ما دام التطبيق منشورًا على هذا العنوان.
