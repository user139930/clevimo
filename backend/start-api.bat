@echo off
cd /d "%~dp0"
"C:\Users\Admin\.workbuddy\binaries\python\versions\3.13.12\python.exe" -m uvicorn app.main:app --port 8000
echo.
echo The API stopped. Press any key to close.
pause >nul
