@echo off
setlocal
for %%I in ("%~dp0..") do set "REPO_DIR=%%~fI"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%REPO_DIR%\scripts\wave-progress-report.ps1" -RepoRoot "%REPO_DIR%"
endlocal
