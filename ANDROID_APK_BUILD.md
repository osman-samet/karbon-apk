# KARBON – Android APK Derleme Rehberi

Bu proje **Capacitor** ve `@capacitor/local-notifications` ile gerçek Android APK çıktısı alacak şekilde yapılandırılmıştır.

## 1. Web Paketini Derle ve Android Projesini Eşitle
```bash
npm install
npm run cap:sync
```

## 2. APK Oluşturma

### Yöntem A: Komut Satırı (Gradle)
```bash
cd android
./gradlew assembleDebug
```
Üretilen APK dosyası:
`android/app/build/outputs/apk/debug/app-debug.apk`

Yayın (Release) imzalı APK için:
```bash
cd android
./gradlew assembleRelease
```

### Yöntem B: Android Studio
```bash
npm run android:open
```
Android Studio açıldıktan sonra **Build > Build Bundle(s) / APK(s) > Build APK(s)** menüsünü kullanın.

## 3. Android Yerel Bildirim İzinleri
`android/app/src/main/AndroidManifest.xml` dosyasında aşağıdaki izinler tanımlıdır:
- `android.permission.POST_NOTIFICATIONS` (Android 13+ bildirim izni)
- `android.permission.SCHEDULE_EXACT_ALARM` ve `android.permission.USE_EXACT_ALARM` (uygulama kapalıyken tam saatinde bildirim)
- `android.permission.RECEIVE_BOOT_COMPLETED` (cihaz yeniden başlatıldığında alarmların korunması)
- `android.permission.WAKE_LOCK` ve `android.permission.VIBRATE`
