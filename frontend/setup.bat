@echo off
cd /d "%~dp0"
echo Installing front-end dependencies. This happens once and takes about a minute.
"C:\Users\Admin\.workbuddy\binaries\node\versions\22.22.2-6\node.exe" "C:\Users\Admin\.workbuddy\binaries\node\versions\22.22.2-6\node_modules\npm\bin\npm-cli.js" install --no-audit --no-fund
echo.
echo Done. You can close this window.
pause
