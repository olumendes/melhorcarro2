@echo off
REM Coleta a OLX neste PC e envia para https://melhorcarro2.pages.dev
REM 1. Instale Python 3.12 em https://www.python.org/downloads/windows/
REM 2. py -3.12 -m pip install curl_cffi
REM 3. Copie scripts\olx.config.example.json para scripts\olx.config.json e cole o token.
REM 4. Teste: scripts\olx-collect.bat
REM 5. Agendador de Tarefas: Criar Tarefa Basica, gatilho Diario, repetir a cada 1 hora,
REM    acao "Iniciar um programa", programa o caminho completo deste .bat.
cd /d "%~dp0\.."
call "%~dp0python-run.bat" scripts\olx_collector.py
exit /b %ERRORLEVEL%
