@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Sign-V62.ps1"
if errorlevel 1 echo Signing did not complete. Review the error above.
pause
