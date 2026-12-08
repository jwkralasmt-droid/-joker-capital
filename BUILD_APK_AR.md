# بناء ملف APK

## الطريقة 1: تلقائياً عبر GitHub (الأسهل)
1. ارفع المشروع كاملاً (بما فيه مجلد `.github`) إلى مستودع GitHub.
2. افتح تبويب **Actions** ثم **Build Android APK** ثم **Run workflow**.
3. بعد دقائق نزّل الملف من **Artifacts** باسم `joker-capital-apk` (بداخله `app-debug.apk`).
4. انقله إلى الجوال وثبّته (فعّل "التثبيت من مصادر غير معروفة").

## الطريقة 2: على جهازك
المتطلبات: Node 22 و JDK 21 و Android SDK (ANDROID_HOME).
```
npm install
npm run android:apk
```
الناتج: `android/app/build/outputs/apk/debug/app-debug.apk`

## ملاحظات
- تسجيل الدخول بحساب Google مخفي داخل التطبيق (لا يعمل داخل WebView). الدخول برقم الجوال والضيف يعملان.
- إن كان مفتاح Firebase API مقيّداً بنطاقات (HTTP referrers) فأضف `https://localhost` أو أزل القيد، وإلا ستفشل الطلبات من التطبيق.
- الـ APK الناتج موقّع بمفتاح debug ويُثبَّت مباشرة. للنشر على Google Play يلزم توقيع release بمفتاحك الخاص.
