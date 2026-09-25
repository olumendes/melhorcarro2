#!/bin/bash

echo "🐍 Instalando dependências Python para scraping..."

# Verificar se Python3 está instalado
if ! command -v python3 &> /dev/null; then
    echo "❌ Python3 não encontrado. Instale Python3 primeiro."
    exit 1
fi

# Verificar se pip está instalado
if ! command -v pip3 &> /dev/null; then
    echo "❌ pip3 não encontrado. Instale pip3 primeiro."
    exit 1
fi

# Instalar dependências
echo "📦 Instalando Playwright, pandas e openpyxl..."
pip3 install playwright==1.63.0 pandas==2.1.3 openpyxl==3.1.2
python3 -m playwright install chromium

# Testar instalação
echo "🧪 Testando instalação..."
python3 -c "
try:
    import playwright
    import pandas
    import openpyxl
    print('✅ Todas as dependências Python estão instaladas!')
except ImportError as e:
    print(f'❌ Erro: {e}')
    exit(1)
"

echo ""
echo "🎉 Instalação concluída!"
echo "📋 Para usar o scraping:"
echo "   1. Execute: npm run dev"
echo "   2. Acesse a aplicação web"
echo "   3. Configure os filtros"
echo "   4. Clique em 'Executar Scraping'"
