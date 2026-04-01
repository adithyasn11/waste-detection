@echo off
REM Database Verification Script for Windows

echo.
echo ============================================================
echo   WASTEVISION DATABASE VERIFICATION
echo ============================================================
echo.

cd backend
call venv\Scripts\activate.bat
python verify_db.py

echo.
pause
