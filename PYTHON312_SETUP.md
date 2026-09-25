# Configuracao Python 3.12 - MelhorCarro

O scraper usa Playwright com Chromium. Selenium, Firefox e GeckoDriver nao sao necessarios.

## Instalacao

1. Instale Python 3.12 em https://python.org/downloads/ e marque `Add Python to PATH`.
2. Confirme:

```cmd
py -3.12 --version
```

3. Instale as dependencias:

```cmd
py -3.12 -m pip install playwright==1.63.0 pandas==2.1.3 openpyxl==3.1.2
py -3.12 -m playwright install chromium
```

Ou execute `install-python312-deps.bat`.

## Validacao

```cmd
py -3.12 -c "import playwright, pandas, openpyxl; print('Playwright, pandas e openpyxl: OK')"
py -3.12 -m playwright install --dry-run chromium
```

## Execucao

```cmd
npx vite --host
```

Abra `http://localhost:8080`, configure os filtros e execute o scraping.

O navegador fica visivel por padrao porque alguns portais bloqueiam sessoes headless. Para um ambiente sem interface, use `PLAYWRIGHT_HEADLESS=1`; nesse modo um portal pode exigir resolucao manual ou bloquear a sessao.

## Troubleshooting

- `playwright module not found`: execute `py -3.12 -m pip install playwright`.
- Executavel Chromium ausente: execute `py -3.12 -m playwright install chromium`.
- Resultados vazios no OLX: execute com navegador visivel e verifique se o portal apresentou uma verificacao humana.
