@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Gemini Scoring Studio (localhost:3456)
echo ======================================================================
echo   KHOI DONG GEMINI SCORING STUDIO - DULIEUDAUTU.COM
echo ======================================================================
echo [*] Dang kiem tra va dong ban Studio cu tren cong 3456 (neu co)...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3456 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }"
timeout /t 1 /nobreak >nul
start "" "http://localhost:3456"
node tools\gemini-scoring-studio\server.mjs
pause
