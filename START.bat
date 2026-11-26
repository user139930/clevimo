@echo off
title Cognify
cd /d "%~dp0"
echo.
echo   Cognify
echo   -------
if not exist "frontend\node_modules" (
  echo   First run: installing dependencies, about one minute...
  pushd frontend
  "C:\Users\Admin\.workbuddy\binaries\node\versions\22.22.2-6\node.exe" "C:\Users\Admin\.workbuddy\binaries\node\versions\22.22.2-6\node_modules\npm\bin\npm-cli.js" install --no-audit --no-fund
  popd
)
echo   Opening the API and the web app in two windows.
echo   Keep both windows open while you use the app.
start "" "%~dp0backend\start-api.bat"
timeout /t 2 /nobreak >nul
start "" "%~dp0frontend\start-web.bat"
echo   Waiting 25 seconds for the first build...
timeout /t 25 /nobreak >nul
start http://localhost:3000
echo.
echo   If the page shows an error, wait 10 seconds and press F5.
echo   To stop: close both black windows.
pause
