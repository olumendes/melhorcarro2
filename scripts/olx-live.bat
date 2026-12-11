@echo off
REM Liga a busca ao vivo da OLX neste PC.
REM Instale o tunel uma vez:
REM   winget install --id Cloudflare.cloudflared -e
REM Agendador de Tarefas, ao fazer logon:
REM   Programa: powershell.exe
REM   Argumentos: -NoProfile -ExecutionPolicy Bypass -File "C:\Users\Luan Mendes\melhorcarro2-olx\scripts\olx-live.ps1"
cd /d "%~dp0\.."
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0olx-live.ps1"
exit /b %ERRORLEVEL%
