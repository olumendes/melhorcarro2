@echo off
REM Prefer a working Python 3.12. On this PC, "py -3" points at a broken 3.13
REM that cannot import encodings.
setlocal
py -3.12 -c "import encodings" >nul 2>&1
if not errorlevel 1 (
  py -3.12 %*
  exit /b %ERRORLEVEL%
)
py -3 -c "import encodings" >nul 2>&1
if not errorlevel 1 (
  py -3 %*
  exit /b %ERRORLEVEL%
)
python -c "import encodings" >nul 2>&1
if not errorlevel 1 (
  python %*
  exit /b %ERRORLEVEL%
)
echo Nenhum Python funcional foi encontrado. Instale Python 3.12 e marque "Add python.exe to PATH".
exit /b 1
