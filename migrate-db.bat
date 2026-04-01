@echo off
echo ╔════════════════════════════════════════════════════════════╗
echo ║   🗄️  DATABASE MIGRATION                                   ║
echo ║   Creates all required tables in Supabase                 ║
echo ╚════════════════════════════════════════════════════════════╝
echo.
cd backend
echo Running migration...
echo.
venv\Scripts\python.exe migrate_db.py
echo.
if %ERRORLEVEL% == 0 (
    echo ╔════════════════════════════════════════════════════════════╗
    echo ║  ✅ MIGRATION COMPLETE - DATABASE READY!                  ║
    echo ╚════════════════════════════════════════════════════════════╝
    echo.
    echo Next step: npm run dev
    echo.
) else (
    echo ╔════════════════════════════════════════════════════════════╗
    echo ║  ❌ MIGRATION FAILED                                       ║
    echo ║  Check the errors above                                   ║
    echo ╚════════════════════════════════════════════════════════════╝
)
pause
