@echo off
cd /d "%~dp0"
title MY NOTES - Ghi chu ca nhan

if not exist "node_modules" (
  echo Dang cai dat thu vien lan dau, vui long cho trong giay lat...
  call npm install
)

rem Chay may chu neu chua chay
curl -s -o nul -m 3 http://127.0.0.1:3000/api/ai/config
if errorlevel 1 (
  start "MY NOTES - may chu" /MIN cmd /c "set MYNOTES_LAN_SYNC=1&& node server.ts"
)

rem Cho den khi ung dung san sang roi moi mo cua so (toi da khoang 2 phut).
rem Lan chay dau sau khi bat may co the mat 30-60 giay.
echo Dang khoi dong MY NOTES, vui long cho...
set /a TRIES=0
:wait_ready
set "CODE="
for /f %%c in ('curl -s -o nul -m 4 -w "%%{http_code}" http://127.0.0.1:3000/node_modules/.vite/deps/react.js') do set "CODE=%%c"
if "%CODE%"=="200" goto ready
set /a TRIES+=1
if %TRIES% geq 60 goto ready
timeout /t 2 /nobreak > nul
goto wait_ready
:ready

rem Uu tien Edge: Edge co san giong doc tieng Viet tu nhien (HoaiMy, NamMinh) cho nut Doc to.
rem Ghi chu luu o may chu (du-lieu), mo bang trinh duyet nao cung thay cung du lieu.
reg query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" > nul 2>&1
if %errorlevel%==0 (
  start "" msedge --app=http://localhost:3000
  exit /b
)

set "HAS_CHROME="
reg query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" > nul 2>&1 && set "HAS_CHROME=1"
reg query "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" > nul 2>&1 && set "HAS_CHROME=1"
if defined HAS_CHROME (
  start "" chrome --app=http://localhost:3000
  exit /b
)

start "" http://localhost:3000