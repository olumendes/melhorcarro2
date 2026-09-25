# Configuração do Scraping de Carros

Este projeto inclui funcionalidade de scraping automático de carros usando Python e Playwright.

## Pré-requisitos

### 1. Python 3.8+
Instale Python 3.8 ou superior:
```bash
# Ubuntu/Debian
sudo apt update
sudo apt install python3 python3-pip

# macOS (com Homebrew)
brew install python

# Windows
# Baixe de https://python.org
```

### 2. Playwright e Chromium
O scraping usa Chromium gerenciado pelo Playwright. Por padrão o navegador é
visível porque o OLX pode bloquear sessões headless. Em servidor sem interface,
configure `PLAYWRIGHT_HEADLESS=1` e aceite que alguns portais podem exigir
resolução manual ou retornar bloqueio.

```bash
python -m pip install -r requirements.txt
python -m playwright install chromium
```

### Rotação de user-agents

O scraper escolhe um user-agent ao abrir cada sessão do Chromium. Por padrão,
ele alterna entre duas versões de identificação Chrome compatíveis com o
Chromium instalado, inclusive entre buscas consecutivas pela interface. As
abas abertas durante a sessão usam o mesmo user-agent.
O valor escolhido aparece no log como `[BROWSER] User-Agent da sessão`.

Para usar uma lista própria, defina `SCRAPER_USER_AGENTS` como um array JSON de
user-agents completos antes de iniciar o servidor. A lista é percorrida em
ordem a cada nova sessão do navegador. Use valores compatíveis com o sistema
operacional e a versão do Chromium; valores vazios ou repetidos são rejeitados.

A rotação não remove bloqueios associados ao IP nem substitui a verificação
humana exigida por um portal.

### 3. Dependências Python
```bash
python -m pip install -r requirements.txt
```

## Como Funciona

1. **Frontend**: Clique em "Buscar Carros" na interface web
2. **Backend**: Express chama o script Python com os filtros
3. **Scraping**: Python executa scraping em OLX e Webmotors
4. **Resultado**: Dados são retornados e exibidos na interface

## Sites Suportados

- **OLX**: Carros usados e seminovos
- **Webmotors**: Carros novos e usados

## Limitações

- Máximo 3 páginas por site (para performance)
- Timeout de 5 minutos por execução
- Chromium do Playwright obrigatório

## Troubleshooting

### Erro "playwright module not found"
```bash
python -m pip install playwright pandas openpyxl
python -m playwright install chromium
```

### Timeout no scraping
- Sites podem estar lentos
- Conexão de internet lenta
- Muitos resultados encontrados

### Performance
O scraping é limitado propositalmente para não sobrecarregar os sites:
- 3 páginas máximo por site
- 20 carros máximo por site
- Delays entre requisições

## Desenvolvimento

Para modificar o scraping, edite `server/scraper/car_scraper.py`. O motor de browser compartilhado está em `server/scraper/playwright_compat.py`:

```python
# Adicionar novos sites
def scraping_novo_site(filtros):
    # Sua implementação aqui
    pass

# Modificar filtros
def executar_scraping(filtros_json):
    # Adicione sua lógica aqui
    pass
```
