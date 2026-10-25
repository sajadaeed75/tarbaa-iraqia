# تَرَبَّعْ عِرَاقِي

لعبة مسابقات جماعية عربية تعمل عبر الويب وCapacitor، وتدعم اللعب دون اتصال، الفئات المحلية والسحابية، حساب النقاط، وسجل المباريات. المشروع مبني باستخدام Vite وReact وTypeScript وFirebase.

## التشغيل المحلي

المتطلبات: Node.js 20 أو أحدث.

```sh
npm ci
npm run dev
```

يفتح Vite اللعبة على `http://localhost:3000`. لفحص الأنواع والاختبارات والبناء:

```sh
npm run lint
npm test
npm run build
npm --prefix functions ci
npm --prefix functions run build
```

## تطبيق Android وملف APK

مشروع Android موجود ضمن `android/` ويستخدم Capacitor بإعداد `com.tarabba.iraqia`. أنشئ أو حدّث APK التجربة محلياً بعد تثبيت Android SDK (Android 36 وBuild Tools 36.0.0) وJDK 21:

```sh
npm ci
npm run lint
npm test
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

على Windows شغّل من مجلد `android` الأمر `java -classpath ".\gradle\wrapper\gradle-wrapper.jar" org.gradle.wrapper.GradleWrapperMain assembleDebug`؛ استخدام wrapper عبر Java يتجنب مشكلة ترميز المسار العربي في `gradlew.bat`. يتضمن Gradle إعداد تجاوز فحص المسارات غير اللاتينية الذي يحتاجه Android Gradle Plugin على Windows. ينتج APK في `android/app/build/outputs/apk/debug/app-debug.apk`. هذا APK Debug للتجربة فقط، وليس إصداراً موقّعاً للنشر. ملفات web assets المنسوخة وملفات Gradle والبناء المحلية مستثناة من Git؛ Workflow يعيد إنشاءها عند كل تشغيل.

يوجد Workflow باسم **Build Android Debug APK** في تبويب GitHub Actions. يعمل يدوياً عبر **Run workflow**، وكذلك عند الدفع إلى فرع `main`. ينفذ فحص TypeScript والاختبارات وبناء الويب، ثم يزامن Capacitor ويبني APK ويرفعه كـ Artifact لمدة 14 يوماً. بعد رفع المستودع إلى GitHub، افتح تشغيل الـ Workflow الناجح ونزّل `tarabba-iraqia-android-debug` من قسم Artifacts. لا يحتاج Workflow إلى أسرار توقيع Android أو صلاحيات كتابة للمستودع.

أنشئ `.env.local` اعتماداً على `.env.example` عند الحاجة. إعداد Firebase Web (`VITE_FIREBASE_*`) معلومات تعريف عميل عامة وليست أسراراً؛ لا تضف مفاتيح Gemini الفعلية، كلمات المرور، مفاتيح حساب الخدمة أو ملفات الاعتماد إلى Git.

## Firebase والمصادقة

1. أضف قيم Web App الخاصة بمشروع Firebase إلى `.env.local` أو استخدم إعداد العميل الافتراضي الموجود في `src/utils/auth.ts`.
2. فعّل Google في Firebase Authentication، وأضف نطاق النشر و`localhost` إلى Authorized domains. لكي يعمل تسجيل الضيف السحابي، فعّل أيضاً مزوّد **Anonymous** من Authentication > Sign-in method في Firebase Console. لم تُغيّر إعدادات المشروع المنشور.
3. عند أول فتح تظهر شاشة ترحيب بخياري «تسجيل الدخول» عبر Google أو «اللعب كضيف». اختيار الضيف ينشئ جلسة Firebase مجهولة عند توفر الخدمة، ويحفظ اختيار الدخول على الجهاز لتجاوز الشاشة لاحقاً. إذا تعذر إنشاء الجلسة، تفتح اللعبة في وضع ضيف محلي وتوضح أن المزامنة السحابية غير متاحة. اللعب المحلي/الأوفلاين لا يتطلب حساباً. حفظ فئة مجتمع أو تعديلها سحابياً يتطلب حساب Firebase موثّق البريد.
4. تسجيل Google وحده لا يمنح صلاحيات إدارية؛ الصلاحيات تُمنح مسبقاً عبر آلية موثوقة. أزيل خيار Facebook من واجهة الدخول، لكن لم تُحذف حسابات Firebase أو بيانات اللاعبين المرتبطة به، وتظل الحسابات القديمة التي لديها جلسة صالحة قابلة للاستعادة.
5. صفحة المطوّرين موجودة على `/admin`، وتستخدم Google Sign-In. يجب أن تكون مطالبات المستخدم وصلاحياته قد مُنحت مسبقاً عبر آلية إدارية موثوقة.
6. لا تمنح الأدوار من المتصفح ولا تفتح `approvedEmails`؛ قواعد Firestore تمنع قراءته وكتابته من العميل. تتم إدارة الأدوار من خلال البنية الإدارية الموثوقة المهيأة للمشروع. لا تضع بيانات حساب الخدمة في هذا المستودع أو تطبيق المتصفح.

### منح صلاحيات مسؤول

عند عدم توفر Cloud Functions، يمكن لمسؤول موثوق لديه صلاحيات Firebase Admin SDK استخدام السكربت المحلي التالي. سجّل دخول ADC على جهاز موثوق، ثم راجع UID والمشروع والصلاحيات قبل التنفيذ؛ `--apply` مطلوب عمداً لأن السكربت يكتب Custom Claims ومستند `adminAccess`:

```sh
gcloud auth application-default login --project=tarbaa-iraqia
node functions/scripts/set-admin-access.mjs FIREBASE_UID tarbaa-iraqia grant canCreateCategories,canEditCategories,canManageQuestions --apply
node functions/scripts/set-admin-access.mjs FIREBASE_UID tarbaa-iraqia revoke --apply
```

الصلاحيات المقبولة: `canCreateCategories`, `canEditCategories`, `canDeleteCategories`, `canMoveQuestions`, `canManageQuestions`, `canCreatePrivateCategories`. منح الصلاحية يتطلب حساب Firebase موثّق البريد، ويحدّث المطالبات ومستند التفويض معاً؛ لا يستطيع هذا السكربت تغيير حساب السوبر أدمن. إذا فشل تحديث Firestore بعد تحديث المطالبات، أعد تشغيل الأمر نفسه بعد معالجة السبب؛ القواعد تتطلب تطابق المطالبات ومستند `adminAccess`. على المستخدم تسجيل الخروج والدخول أو تحديث رمز Firebase بعد تغيير صلاحياته. لا تشغّل هذه الأوامر للاختبار على مشروع الإنتاج، ولا تحفظ بيانات ADC أو مفاتيح اعتماد في المستودع.

## إدارة المحتوى وفئات المجتمع

- المسؤول المخوّل يفتح `http://localhost:3000/admin` أو «لوحة المطوّرين» من قائمة اللعبة. تعرض اللوحة إدارة الفئات وأسئلتها وتستخدم الصلاحيات الحالية؛ الصلاحيات الدقيقة تظل مفروضة بقواعد Firebase.
- اللاعب المسجل بحساب موثّق يختار «إنشاء فئة»، وينشئ فئة مجتمع عامة. من «فئاتي» يستطيع تعديل أسئلته ومرفقاته أو حذف فئاته فقط. لا يستطيع اللاعب إنشاء فئات خاصة أو تعديل فئات اللعبة الأساسية أو فئات الآخرين.
- العب دون اتصال كما في السابق؛ لكن عمليات النشر والمزامنة والرفع لا تُعد ناجحة إلا بعد تأكيد Firebase.
- لإضافة وسائط لفئة جديدة، احفظ الفئة أولاً ثم افتحها من «فئاتي» لإضافة المرفقات. تقبل الواجهة JPG/PNG/WebP وMP4/WebM وMP3/WAV/M4A حتى 20MB لكل ملف، مع معاينة وتقدم الرفع. تظهر مرفقات السؤال في نافذة السؤال، ومرفقات الفئة في لوحة اختيارها.
- لا تحذف اللعبة تلقائياً ملفات قديمة لا يمكن إثبات ملكيتها. حذف المرفق من المحرر يحذف ملف Storage بعد نجاح حفظ التعديل، وبالقدر الذي تسمح به قواعد الملكية.

## Firebase Storage والقواعد

قواعد Firestore وStorage المحلية موجودة في `firestore.rules` و`storage.rules`، ولا تُنشر تلقائياً. قواعد Storage الجديدة تربط المسارات بهوية الرافع ومعرّف الفئة ونوع الاستخدام، وتتحقق من صلاحيات مالك المجتمع أو المسؤول، ونوع الملف وحجمه. رفع الملفات يتطلب وجود فئة محفوظة أولاً.

تحقق يدوياً من تفعيل Firebase Storage ووجود bucket مسموح به للمشروع الحالي وخطة Spark قبل توقع عمل الرفع السحابي. لا تغيّر الخطة أو تفعّل الفوترة من هذه الأداة. إن لم تسمح إعدادات المشروع الحالية بالوصول إلى Storage، ستعرض الواجهة فشل الرفع ولا تحفظ رابطاً غير صالح. اختبارات Emulator محلية لا تثبت أن القواعد المنشورة أو bucket الإنتاج مهيأان بالطريقة نفسها.

لتشغيل اختبارات القواعد على Emulator استخدم مشروعاً تجريبياً يبدأ بـ `demo-` فقط. لا توجّه الاختبارات إلى مشروع إنتاجي. قبل أي نشر يدوي، راجع القواعد المنشورة وقارنها بالتغييرات المحلية؛ لا تنفذ النشر دون مراجعة وموافقة منفصلة.

## إعداد GitHub بأمان

```sh
git status --short
git add .
git diff --cached
```

تأكد قبل الالتزام من عدم تضمين `.env.local` أو ملفات اعتماد أو أسرار. `.gitignore` يستثني ملفات البيئة المحلية وملفات حساب الخدمة و`node_modules` ومخرجات البناء وملفات Firebase المحلية. إعداد Firebase Web الظاهر في كود العميل ليس مفتاحاً سرياً؛ حماية البيانات تأتي من Authentication وSecurity Rules. لا تنفذ `git push` قبل مراجعة محتوى الالتزام ومنح الإذن.
