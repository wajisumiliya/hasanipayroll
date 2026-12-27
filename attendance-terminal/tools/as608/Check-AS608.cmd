@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Check-AS608.ps1"
if errorlevel 1 echo Diagnostic stopped. Do not change sensor voltage, password or wiring without vendor instructions.
pause
