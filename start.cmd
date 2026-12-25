@echo off
rem TunaToast server in a window. Not needed if the OBS script tunatoast.lua is added: it starts the server itself.
title TunaToast
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0app\server.ps1"
set "code=%errorlevel%"
pause
exit /b %code%
