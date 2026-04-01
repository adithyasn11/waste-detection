@echo off
REM Database Reset Script for Windows
REM Drops all tables and recreates fresh schema

echo.
echo ============================================================
echo   WASTEVISION DATABASE RESET
echo ============================================================
echo.
echo WARNING: This will DELETE all data in your database!
echo.
set /p confirm="Are you sure you want to continue? (yes/no): "

if /i not "%confirm%"=="yes" (
    echo.
    echo Reset cancelled.
    echo.
    exit /b 0
)

echo.
echo Starting database reset...
echo.

cd backend
call venv\Scripts\activate.bat
python reset_db.py

if %ERRORLEVEL% EQU 0 (
    echo.
    echo ============================================================
    echo   SUCCESS: Database reset completed!
    echo ============================================================
    echo.
) else (
    echo.
    echo ============================================================
    echo   ERROR: Database reset failed!
    echo ============================================================
    echo.
    exit /b 1
)

pause
