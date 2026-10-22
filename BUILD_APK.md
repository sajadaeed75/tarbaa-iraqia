# دليل بناء تطبيق أندرويد (Android APK) — مشروع تربع العراقية

تم تجهيز المشروع بالكامل للتحويل إلى تطبيق Android أصلي يعمل أوفلاين باستخدام **Capacitor**.

---

## المتطلبات الأساسية على جهازك:
1. **Node.js** (إصدار 18 أو أحدث).
2. **Android Studio** مع تثبيت Android SDK و Build Tools.

---

## خطوات البناء خطوة بخطوة:

### الخطوة 1: تثبيت التبعيات وبناء حزمة الويب
افتح موجه الأوامر (Terminal / PowerShell) داخل مجلد المشروع ونفّذ:
```bash
npm install
npm run build
```
سيؤدي هذا الأمر إلى توليد مجلد `dist/` المحتوي على كامل ملفات اللعبة بعد الإصلاحات.

---

### الخطوة 2: تهيئة غلاف Capacitor للأندرويد
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
```
سيقوم هذا بإنشاء مجلد مشروع أندرويد أصلي كامل داخل مجلد `android/`.

---

### الخطوة 3: استخراج ملف الـ APK النهائي

#### الطريقة الأولى (عبر Android Studio - الأسهل والأضمن):
```bash
npx cap open android
```
1. سيفتح المشروع تلقائياً في Android Studio.
2. انتظر ثوانٍ حتى يكتمل فحص Gradle.
3. من القائمة العلوية اختر: **Build** > **Build Bundle(s) / APK(s)** > **Build APK(s)**.
4. فور اكتمال البناء ستظهر لك رسالة تفيد بنجاح البناء مع رابط مباشر للمجلد الذي يحوي ملف الـ `apk`.

#### الطريقة الثانية (عبر موجه الأوامر مباشرة):
```bash
cd android
./gradlew assembleDebug
```
ستجد ملف الـ APK الناتج جاهزاً للتثبيت المباشر على الهاتف في المسار:
`android/app/build/outputs/apk/debug/app-debug.apk`

---

## مفاتيح التوقيع لمتجر Google Play:
إذا أردت نشر التطبيق لاحقاً كنسخة رسمية Signed Release على متجر Google Play، ستجد ملفات التوقيع الرسمية جاهزة ومحفوظة داخل:
`public/assets/aistudio/`
وتشمل `signing.keystore` مع بيانات التوقيع الكاملة.
