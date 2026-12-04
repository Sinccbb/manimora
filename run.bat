@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules\electron\dist\electron.exe" (
    echo [ManiMora] Dependencies not found. Running npm install...
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed. Please run setup-manimora.bat first.
        pause
        exit /b 1
    )
    if not exist "node_modules\electron\dist\electron.exe" (
        if exist "node_modules\electron\install.js" (
            echo [ManiMora] Downloading Electron binary...
            node node_modules\electron\install.js
        )
    )
)

set "NEED_BUILD=0"
if not exist "dist\index.html" set "NEED_BUILD=1"
if not exist "dist-electron\main.js" set "NEED_BUILD=1"

if "%NEED_BUILD%"=="1" (
    echo [ManiMora] Building application...
    call npm run build
    if errorlevel 1 (
        echo [ERROR] Build failed. Please run setup-manimora.bat or check npm run build.
        pause
        exit /b 1
    )
)

if not exist "dist-electron\main.js" (
    echo [ERROR] dist-electron\main.js is still missing. Please run setup-manimora.bat.
    pause
    exit /b 1
)

set "NODE_ENV=production"
powershell -NoProfile -WindowStyle Hidden -Command "Start-Process -FilePath '%~dp0node_modules\electron\dist\electron.exe' -ArgumentList '.' -WorkingDirectory '%~dp0' -WindowStyle Normal"
exit /b 0
