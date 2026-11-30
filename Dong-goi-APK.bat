@echo off
rem Dong goi MY NOTES thanh file APK cho dien thoai Android.
rem Can: Android Studio (dung JDK di kem) va Android SDK da cai.
cd /d "%~dp0"
set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
if not exist "%JAVA_HOME%\bin\java.exe" (
  echo Khong thay Android Studio. Cai Android Studio truoc roi chay lai.
  pause
  exit /b 1
)
if not exist "node_modules" call npm install
echo Buoc 1/3: dung giao dien...
call npx vite build || goto fail
echo Buoc 2/3: chep giao dien vao du an Android...
call npx cap copy android || goto fail
echo Buoc 3/3: dung APK...
pushd android
call gradlew.bat assembleDebug --console=plain || (popd & goto fail)
popd
copy /y "android\app\build\outputs\apk\debug\app-debug.apk" "MY-NOTES.apk" > nul
echo Xong: MY-NOTES.apk
pause
exit /b 0
:fail
echo Dong goi that bai, xem loi o tren.
pause
exit /b 1
