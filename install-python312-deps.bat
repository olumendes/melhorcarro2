@echo off
echo 🐍 Instalando dependencias Python 3.12 para scraping...

REM Verificar se Python 3.12 esta instalado
py -3.12 --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Python 3.12 nao encontrado. Instale Python 3.12:
    echo    https://python.org/downloads/
    echo    ⚠️ IMPORTANTE: Marque "Add Python to PATH" durante a instalacao
    pause
    exit /b 1
)

echo ✅ Python 3.12 encontrado: 
py -3.12 --version

REM Verificar se pip esta disponivel
py -3.12 -m pip --version >nul 2>&1
if errorlevel 1 (
    echo ❌ pip nao encontrado no Python 3.12
    pause
    exit /b 1
)

echo ✅ pip encontrado no Python 3.12: 
py -3.12 -m pip --version

REM Instalar dependencias especificamente no Python 3.12
echo 📦 Instalando Playwright, pandas e openpyxl no Python 3.12...
py -3.12 -m pip install playwright==1.63.0 pandas==2.1.3 openpyxl==3.1.2
py -3.12 -m playwright install chromium

if errorlevel 1 (
    echo ❌ Erro ao instalar dependencias no Python 3.12
    pause
    exit /b 1
)


REM Testar instalacao Python 3.12
echo 🧪 Testando instalacao das bibliotecas no Python 3.12...
py -3.12 -c "
try:
    import playwright
    import pandas  
    import openpyxl
    print('✅ Todas as dependencias estao instaladas no Python 3.12!')
except ImportError as e:
    print(f'❌ Erro: {e}')
    exit(1)
"

if errorlevel 1 (
    echo ❌ Erro ao importar bibliotecas no Python 3.12
    pause
    exit /b 1
)

echo.
echo 🎉 Instalacao Python 3.12 concluida!
echo 📋 Para usar o scraping:
echo    1. Execute: npx vite --host
echo    2. Acesse a aplicacao web
echo    3. Configure os filtros
echo    4. Clique em 'Executar Scraping'
echo.
echo 🐍 Sistema configurado para usar Python 3.12
echo.
pause
