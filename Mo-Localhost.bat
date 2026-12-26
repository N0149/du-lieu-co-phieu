@echo off
chcp 65001 >nul
title Du Lieu Dau Tu - Localhost (Port 3000)

set "PROJECT_DIR=%~dp0"
if not exist "%PROJECT_DIR%package.json" (
    set "PROJECT_DIR=D:\hoc\lap trinh\du-lieu-co-phieu\"
)

cd /d "%PROJECT_DIR%"
if not exist "package.json" (
    echo [LOI] Khong tim thay thu muc du an tai: %PROJECT_DIR%
    pause
    exit /b 1
)

:: Kiem tra xem cong 3000 da chay san chua
netstat -ano | findstr ":3000 " | findstr "LISTENING" >nul 2>&1
if %errorlevel%==0 (
    echo [OK] Localhost dang chay san tren cong 3000. Dang mo trinh duyet...
    start "" "http://localhost:3000"
    ping -n 3 127.0.0.1 >nul
    exit /b 0
)

echo ==================================================
echo   KHOI DONG LOCALHOST - DU LIEU DAU TU (PORT 3000)
echo ==================================================
echo.
echo [1/3] Don cache .next tranh loi Turbopack...
if exist ".next" rmdir /s /q ".next" >nul 2>&1

echo [2/3] Dang khoi dong server va tu dong mo trinh duyet khi san sang...
echo       (Giu cua so nay mo khi dung web. Dong cua so de tat localhost.)
echo.

:: Chay nen doi http://localhost:3000 tra ve HTTP 200 roi tu dong mo trinh duyet
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "$ua='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'; for($i=0; $i -lt 90; $i++){ Start-Sleep -Seconds 2; try { $r = Invoke-WebRequest -Uri 'http://localhost:3000/' -UserAgent $ua -UseBasicParsing -TimeoutSec 120; if($r.StatusCode -eq 200){ Start-Process 'http://localhost:3000'; break } } catch {} }"

echo [3/3] Dang chay: pnpm dev
echo.
call pnpm dev

if %errorlevel% neq 0 (
    echo.
    echo [LOI] Server da dung voi ma loi %errorlevel%.
    pause
)
