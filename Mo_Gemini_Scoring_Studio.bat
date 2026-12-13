@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Gemini Scoring Studio (localhost:3456)
echo ======================================================================
echo   KHOI DONG GEMINI SCORING STUDIO - DULIEUDAUTU.COM
echo ======================================================================
echo.
start "" "http://localhost:3456"
node tools\gemini-scoring-studio\server.mjs
pause
