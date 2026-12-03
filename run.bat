@echo off
setlocal
cd /d "%~dp0"

if not exist "dist\index.html" (
    call npm run build
) else if not exist "dist-electron\main.js" (
    call npm run build
)

set "NODE_ENV=production"
powershell -NoProfile -WindowStyle Hidden -Command "Start-Process -FilePath '%~dp0node_modules\electron\dist\electron.exe' -ArgumentList '.' -WorkingDirectory '%~dp0' -WindowStyle Normal"
exit /b 0
