@echo off
echo 🐍 Instalando dependencias Python para scraping no Windows...

REM Verificar se Python esta instalado
python --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Python nao encontrado. Instale Python primeiro:
    echo    https://python.org/downloads/
    echo    ⚠️ IMPORTANTE: Marque "Add Python to PATH" durante a instalacao
    pause
    exit /b 1
)

echo ✅ Python encontrado: 
python --version

REM Verificar se pip esta disponivel
python -m pip --version >nul 2>&1
if errorlevel 1 (
    echo ❌ pip nao encontrado. Reinstale Python com pip incluso.
    pause
    exit /b 1
)

echo ✅ pip encontrado: 
python -m pip --version

REM Instalar dependencias
echo 📦 Instalando Playwright, pandas e openpyxl...
python -m pip install playwright==1.63.0 pandas==2.1.3 openpyxl==3.1.2
python -m playwright install chromium

if errorlevel 1 (
    echo ❌ Erro ao instalar dependencias Python
    pause
    exit /b 1
)


REM Testar instalacao Python
echo 🧪 Testando instalacao das bibliotecas...
python -c "
try:
    import playwright
    import pandas  
    import openpyxl
    print('✅ Todas as dependencias Python estao instaladas!')
except ImportError as e:
    print(f'❌ Erro: {e}')
    exit(1)
"

if errorlevel 1 (
    echo ❌ Erro ao importar bibliotecas
    pause
    exit /b 1
)

echo.
echo 🎉 Instalacao concluida!
echo 📋 Para usar o scraping:
echo    1. Execute: npm run dev
echo    2. Acesse a aplicacao web
echo    3. Configure os filtros
echo    4. Clique em 'Executar Scraping'
echo.
echo ⚠️ Se der erro, verifique a instalacao do Playwright.
echo.
pause
