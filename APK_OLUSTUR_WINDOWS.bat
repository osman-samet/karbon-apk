@echo off
chcp 65001 >nul
echo ============================================
echo   KARBON - Android APK Hazirlama Scripti
echo ============================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [HATA] Node.js bulunamadi. Lutfen https://nodejs.org adresinden LTS surumunu kurun.
  pause
  exit /b 1
)

echo [1/3] Bagimliliklar kuruluyor...
call npm install
if %errorlevel% neq 0 (
  echo [HATA] npm install basarisiz oldu.
  pause
  exit /b 1
)

echo [2/3] Web paketi derleniyor ve Capacitor Android projesine aktariliyor...
call npm run cap:sync
if %errorlevel% neq 0 (
  echo [HATA] Derleme veya Capacitor esitleme basarisiz oldu.
  pause
  exit /b 1
)

echo [3/3] Android Debug APK derleniyor...
cd android
call gradlew.bat assembleDebug
if %errorlevel% neq 0 (
  echo.
  echo [BILGI] Gradle APK derlemesi icin Android Studio / Android SDK kurulu olmalidir.
  echo Projeyi Android Studio'da acmak icin: npm run android:open
  cd ..
  pause
  exit /b 1
)

echo.
echo [BASARILI] APK olusturuldu:
echo android\app\build\outputs\apk\debug\app-debug.apk
cd ..
pause
