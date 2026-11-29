@echo off
cd /d "%~dp0"
echo Deploying to https://op-edemo.web.app ...
echo.
call firebase deploy --only hosting
echo.
if %errorlevel% equ 0 (
    echo [OK] Deployed: https://op-edemo.web.app
) else (
    echo [ERROR] Deploy failed. If auth expired, run: firebase login --reauth
)
echo.
pause
