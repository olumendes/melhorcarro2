@echo off
REM Coleta a OLX neste PC e envia para https://melhorcarro2.pages.dev
REM 1. Instale Python 3 em https://www.python.org/downloads/ e marque "Add python.exe to PATH".
REM 2. py -3 -m pip install curl_cffi
REM 3. Copie scripts\olx.config.example.json para scripts\olx.config.json e cole o token.
REM 4. Teste: py -3 scripts\olx_collector.py
REM 5. Agendador de Tarefas: Criar Tarefa Basica, gatilho Diario, repetir a cada 1 hora
REM    por 1 dia, acao "Iniciar um programa", programa este arquivo .bat.
REM    Marque "Executar estando o usuario conectado ou nao" se quiser coletar com a tela bloqueada.
REM
REM Busca ao vivo, opcional, so enquanto o PC estiver ligado:
REM    py -3 scripts\olx_collector.py --serve 8787
REM    cloudflared tunnel --url http://127.0.0.1:8787
REM    Grave a URL https://....trycloudflare.com como OLX_TUNNEL_URL no projeto Pages melhorcarro2.
cd /d "%~dp0\.."
py -3 scripts\olx_collector.py
exit /b %ERRORLEVEL%
