@echo off
REM Setup script for Windows
REM This script automates the setup process for the waste detection system

echo.
echo ================================
echo Waste Detection System - Setup
echo ================================
echo.

REM Check if Python is installed
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Python is not installed or not in PATH
    echo Please install Python 3.8+ from https://www.python.org
    pause
    exit /b 1
)

echo [1/5] Python found. Creating virtual environment...
cd backend
python -m venv venv
if %errorlevel% neq 0 (
    echo ERROR: Failed to create virtual environment
    pause
    exit /b 1
)

echo [2/5] Activating virtual environment...
call venv\Scripts\activate.bat
if %errorlevel% neq 0 (
    echo ERROR: Failed to activate virtual environment
    pause
    exit /b 1
)

echo [3/5] Installing dependencies...
pip install -r requirements.txt --upgrade
if %errorlevel% neq 0 (
    echo ERROR: Failed to install dependencies
    pause
    exit /b 1
)

echo [4/5] Checking for .env file...
if not exist ".env" (
    echo Creating .env from template...
    copy .env.example .env
    echo.
    echo IMPORTANT: Please edit .env and add your Supabase credentials!
    echo.
)

echo [5/5] Setup complete!
echo.
echo ================================
echo Next steps:
echo ================================
echo.
echo 1. Edit backend\.env with your Supabase credentials
echo 2. Ensure model weights exist at: ..\runs\detect\waste_v2\weights\best.pt
echo 3. Run: python main.py
echo.
echo API will be available at: http://localhost:8000
echo.

pause
