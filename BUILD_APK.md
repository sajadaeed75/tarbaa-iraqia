# بناء ملف Android APK

يستخدم المشروع Capacitor 8 ومعرّف التطبيق `com.tarabba.iraqia`. يمكن بناء نسخة Debug محلياً باستخدام Node.js 22 وJDK 21 وAndroid SDK API 36:

```sh
npm ci
npm run lint
npm test
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

ملف التجربة الناتج:

`android/app/build/outputs/apk/debug/app-debug.apk`

على Windows استخدم `.\gradlew.bat assembleDebug` من مجلد Android. إذا كان مسار المشروع يتضمن أحرفاً غير لاتينية، فالإعداد `android.overridePathCheck=true` موجود في `android/gradle.properties`.

يمكن أيضاً تشغيل Workflow **Build Android Debug APK** يدوياً من GitHub Actions أو عبر الدفع إلى `main`. ينفذ الاختبارات والبناء ويرفع APK كـ Artifact لمدة 14 يوماً. الـAPK الناتج Debug للتجربة وليس إصداراً للنشر. لا يحتاج البناء إلى ملف توقيع إنتاجي أو أسرار.
