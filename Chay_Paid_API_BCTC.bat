@echo off
chcp 65001 >nul
title BCTC PAID API PIPELINE - GEMINI $300 / $10
color 0A
cd /d "%~dp0"

echo ========================================================================
echo    BCTC PAID API PIPELINE (PDF -^> MD + AUTO-AUDIT + DIFF SHEET)
echo ========================================================================
echo.
python scripts\bctc_paid_pipeline.py --budget
echo.
echo Chon che do chay:
echo   [1] Quet PDF & uoc tinh chi phi (Dry-Run - $0) cho Quy_4_2026
echo   [2] Chay Paid API (Goi $300, 2 luong) cho Quy_4_2026 + Sync R2
echo   [3] Chay Paid API cho 1 ma cu the (VD: VNM)
echo   [4] Chay Paid API (Goi $10/thang) cho Quy_4_2026
echo   [5] Chay Paid API cho BCTC_2026 (Kiem toan nam 2026)
echo   [0] Thoat
echo.
set /p CHOICE="Nhap lua chon (0-5): "

if "%CHOICE%"=="1" (
  python scripts\bctc_paid_pipeline.py --dry-run --target Quy_4_2026
) else if "%CHOICE%"=="2" (
  python scripts\bctc_paid_pipeline.py --profile credit300 --target Quy_4_2026 --workers 2 --sync-r2
) else if "%CHOICE%"=="3" (
  set /p TK="Nhap ma co phieu (VD: VNM hoac VNM,FPT): "
  python scripts\bctc_paid_pipeline.py --profile credit300 --target Quy_4_2026 --ticker "%TK%" --sync-r2
) else if "%CHOICE%"=="4" (
  python scripts\bctc_paid_pipeline.py --profile monthly10 --target Quy_4_2026 --workers 2 --sync-r2
) else if "%CHOICE%"=="5" (
  python scripts\bctc_paid_pipeline.py --profile credit300 --target BCTC_2026 --workers 2 --sync-r2
) else (
  exit /b 0
)

echo.
pause
