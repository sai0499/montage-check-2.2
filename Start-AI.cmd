@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\Model.ps1"
set "START_RESULT=%ERRORLEVEL%"
if not "%START_RESULT%"=="0" pause
exit /b %START_RESULT%
