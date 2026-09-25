# Cloudflare Tunnel Setup for melhorcarro

Este guia orienta como usar Cloudflare Tunnel para expor seu backend local e conectá-lo ao frontend hospedado em Cloudflare Pages.

## Setup Rápido

### 1. **Terminal 1: Iniciar servidor local com Node + Python**

```bash
npm run dev
# O servidor estará disponível em http://localhost:8080
```

### 2. **Terminal 2: Criar túnel Cloudflare**

```bash
cloudflared tunnel --url http://localhost:8080
```

Você receberá uma URL como:
```
https://remained-opened-devon-strengthen.trycloudflare.com
```

**Guarde esta URL!**

### 3. **Terminal 3: Build e Deploy no Cloudflare Pages**

```bash
# Build frontend com a URL do túnel
npm run build:client -- --tunnel-url=https://remained-opened-devon-strengthen.trycloudflare.com

# Deploy do frontend
wrangler pages deploy dist/spa --project-name melhorcarro-front
```

Ou use o script simplificado:

```bash
# Define a variável de ambiente
$env:VITE_API_BASE_URL = "https://remained-opened-devon-strengthen.trycloudflare.com"

# Build e deploy
npm run build:client
wrangler pages deploy dist/spa --project-name melhorcarro-front
```

## Como Funciona

1. **Servidor Local** (`localhost:8080`)
   - Express + Vite dev server
   - Python scraper
   - Todos os `/api/*` endpoints

2. **Cloudflare Tunnel**
   - Expõe `localhost:8080` para a internet
   - Fornece URL pública (ex: `trycloudflare.com`)
   - Sem necessidade de configurar firewall

3. **Frontend em Cloudflare Pages**
   - HTML/CSS/JS estático
   - `VITE_API_BASE_URL` aponta para o túnel
   - Todas as requisições `/api/*` vão para o backend local

## Variáveis de Ambiente

### `VITE_API_BASE_URL`
- **Desenvolvimento**: deixe vazio (usa `localhost:8080`)
- **Produção (Cloudflare Pages)**: defina para a URL do túnel

### `CF_WORKER_PUBLISH_URL` (Opcional, para SSE streaming)
Se quiser usar WebSocket/SSE streaming:
```bash
$env:CF_WORKER_PUBLISH_URL = "https://melhorcarro-sessions.workers.dev"
```

## Troubleshooting

### Erro: "Nenhum interpretador Python disponível"
- Certifique-se que Python 3.12+ está instalado: `python --version`
- O scraper precisa estar em `server/scraper/car_scraper.py`

### Erro: "Cannot determine default origin certificate path"
- Este erro no túnel é normal para túneis rápidos (sem autenticação)
- O túnel continuará funcionando, apenas com aviso

### Timeout ao fazer scraping
- O timeout pode ocorrer em scraping longos
- Considere implementar cache ou limitar o escopo do scraping

## Automation Script (Opcional)

Crie um arquivo `deploy_with_tunnel.ps1`:

```powershell
param(
    [Parameter(Mandatory=$true)]
    [string]$TunnelUrl
)

Write-Host "Building with tunnel URL: $TunnelUrl"
$env:VITE_API_BASE_URL = $TunnelUrl
npm run build:client

Write-Host "Deploying to Cloudflare Pages..."
wrangler pages deploy dist/spa --project-name melhorcarro-front

Write-Host "Deployment complete!"
```

Use assim:
```bash
.\deploy_with_tunnel.ps1 -TunnelUrl "https://remained-opened-devon-strengthen.trycloudflare.com"
```
