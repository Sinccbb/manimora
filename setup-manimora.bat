@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

echo ============================================================
echo   ManiMora - Windows Dependency ^& Project Setup
echo ============================================================
echo.

:: [1/6] Check winget availability
echo [1/6] Checking Windows Package Manager (winget)...
where winget >nul 2>&1
if errorlevel 1 (
    echo [ERROR] winget was not found on this system.
    echo Please install "App Installer" from the Microsoft Store, then re-run this script.
    pause
    exit /b 1
)
echo [OK] winget is available.
echo.

:: [2/6] Check & Install Node.js (LTS)
echo [2/6] Checking Node.js (LTS)...
where node >nul 2>&1
if errorlevel 1 (
    echo [INSTALLING] Node.js LTS via winget...
    winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
) else (
    for /f "delims=" %%v in ('node -v') do echo [OK] Node.js found: %%v
)
echo.

:: [3/6] Check & Install Python 3.12
echo [3/6] Checking Python...
where python >nul 2>&1
if errorlevel 1 (
    where py >nul 2>&1
    if errorlevel 1 (
        echo [INSTALLING] Python 3.12 via winget...
        winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements
    ) else (
        for /f "delims=" %%v in ('py --version') do echo [OK] Python Launcher found: %%v
    )
) else (
    for /f "delims=" %%v in ('python --version') do echo [OK] Python found: %%v
)
echo.

:: [4/6] Check & Install FFmpeg (includes ffprobe)
echo [4/6] Checking FFmpeg ^& FFprobe...
set "NEED_FFMPEG=0"
where ffmpeg >nul 2>&1 || set "NEED_FFMPEG=1"
where ffprobe >nul 2>&1 || set "NEED_FFMPEG=1"
if "!NEED_FFMPEG!"=="1" (
    echo [INSTALLING] FFmpeg via winget...
    winget install -e --id Gyan.FFmpeg --accept-package-agreements --accept-source-agreements
) else (
    echo [OK] FFmpeg and FFprobe are available.
)
echo.

:: [5/6] Check & Install LaTeX (MiKTeX) for Manim MathTex
echo [5/6] Checking LaTeX (pdflatex ^& dvisvgm)...
set "NEED_TEX=0"
where pdflatex >nul 2>&1 || set "NEED_TEX=1"
where dvisvgm >nul 2>&1 || set "NEED_TEX=1"
if "!NEED_TEX!"=="1" (
    echo [INSTALLING] MiKTeX via winget...
    echo [NOTE] On your first Manim MathTex render, MiKTeX may auto-download missing packages.
    winget install -e --id MiKTeX.MiKTeX --accept-package-agreements --accept-source-agreements
) else (
    echo [OK] LaTeX (pdflatex ^& dvisvgm) is available.
)
echo.

:: Refresh PATH from Windows Registry so newly installed tools work immediately
echo [6/6] Refreshing PATH, installing Manim ^& npm dependencies...
set "SYS_PATH="
set "USR_PATH="
for /f "tokens=2*" %%A in ('reg query "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment" /v Path 2^>nul') do set "SYS_PATH=%%B"
for /f "tokens=2*" %%A in ('reg query "HKCU\Environment" /v Path 2^>nul') do set "USR_PATH=%%B"
if defined SYS_PATH if defined USR_PATH (
    set "PATH=!SYS_PATH!;!USR_PATH!"
) else if defined SYS_PATH (
    set "PATH=!SYS_PATH!"
) else if defined USR_PATH (
    set "PATH=!USR_PATH!"
)

:: Install / upgrade pip and Manim Community Edition
python -m pip install --upgrade pip manim
if errorlevel 1 (
    echo [WARN] Could not install manim via "python -m pip". Trying "py -m pip"...
    py -m pip install --upgrade pip manim
)

:: Install Node dependencies
call npm install
if errorlevel 1 (
    echo [ERROR] npm install failed. Check your network connection and try again.
    pause
    exit /b 1
)

if not exist "node_modules\electron\dist\electron.exe" (
    if exist "node_modules\electron\install.js" (
        echo [SETUP] Downloading Electron binary...
        node node_modules\electron\install.js
    )
)

:: Build Vite frontend and Electron main/preload bundles
echo [BUILD] Building ManiMora app...
call npm run build
if errorlevel 1 (
    echo [ERROR] npm run build failed. Please check the errors above.
    pause
    exit /b 1
)

:: Copy .env.example to .env if missing
if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >nul
        echo [OK] Created .env from .env.example
    )
)

:: Generate ManiMora.lnk shortcut with custom icon
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\create-shortcut.ps1"

echo.
echo ============================================================
echo   Final Health Check
echo ============================================================
where node >nul 2>&1 && (for /f "delims=" %%v in ('node -v') do echo   Node.js  : %%v) || echo   Node.js  : [MISSING]
where npm >nul 2>&1 && (for /f "delims=" %%v in ('call npm -v') do echo   npm      : %%v) || echo   npm      : [MISSING]
where python >nul 2>&1 && (for /f "delims=" %%v in ('python --version') do echo   Python   : %%v) || echo   Python   : [MISSING]
where ffmpeg >nul 2>&1 && (echo   FFmpeg   : [OK]) || echo   FFmpeg   : [MISSING]
where pdflatex >nul 2>&1 && (echo   LaTeX    : [OK]) || echo   LaTeX    : [WARN - restart terminal if just installed]
where manim >nul 2>&1 && (for /f "delims=" %%v in ('manim --version') do echo   Manim    : %%v) || echo   Manim    : [WARN - check Python Scripts PATH]
echo ============================================================
echo.
echo Setup complete! You can now double-click "ManiMora.lnk" (or run "npm run dev").
echo.
pause
