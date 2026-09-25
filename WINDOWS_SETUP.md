# Configuracao Windows - MelhorCarro

## Pre-requisitos

- Windows 10 ou superior
- Python 3.12 recomendado
- Node.js 18 ou superior

## Instalacao automatica

Execute na raiz do projeto:

```powershell
.\install-python312-deps.bat
npm install
npx playwright install chromium
```

O instalador Python configura Playwright, pandas e openpyxl. Nao e necessario instalar Firefox, GeckoDriver ou ChromeDriver.

## Execucao

```powershell
npm run dev
```

Abra `http://localhost:8080` e inicie o scraping pela interface.

O Chromium fica visivel por padrao para reduzir bloqueios de portais e permitir verificacao humana. Para executar sem interface, defina `PLAYWRIGHT_HEADLESS=1` antes de iniciar o processo.

## Diagnostico

```powershell
python -c "import playwright, pandas, openpyxl; print('Dependencias OK')"
python -m playwright install chromium
python -m py_compile server/scraper/playwright_compat.py server/scraper/car_scraper.py
```

Se o OLX retornar uma pagina de verificacao, mantenha o navegador visivel, conclua a verificacao manualmente e aguarde o scraper continuar.
