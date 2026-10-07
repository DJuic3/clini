@echo off
cd /d "%~dp0"
set "CLINIVOICE_DIR=%~dp0"
if "%CLINIVOICE_DIR:~-1%"=="\" set "CLINIVOICE_DIR=%CLINIVOICE_DIR:~0,-1%"
if not defined CLINIVOICE_ADMIN_URL set "CLINIVOICE_ADMIN_URL=http://localhost:3000"
if not defined CLINIVOICE_SEED set "CLINIVOICE_SEED=1"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\windows-remote-install.ps1"
echo.
echo If the install succeeded, open http://localhost:3000 in a browser on this PC.
pause
