@echo off
setlocal
set "REPO_DIR=D:\GitHub\WAVE-cloud"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%REPO_DIR%\scripts\wave-progress-report.ps1"
endlocal
