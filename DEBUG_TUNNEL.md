# Debug Guide: Cloudflare Tunnel + Scraping

## Problema Identificado

Quando você faz scraping via Cloudflare Pages → Cloudflare Tunnel, podem ocorrer erros de:
1. **CORS** - Navegador bloqueia requisição cross-origin
2. **Timeout** - Requisição demora muito (Python scraper)
3. **Worker Mode** - Modo de Durable Objects ativado sem estar configurado

## Solução Implementada

✅ **CORS** - Configurado no Express com `origin: "*"`
✅ **Worker Mode** - Desativado (forçar modo direto POST)
✅ **Logging** - Adicionado para debug

## Teste Rápido

### 1. Verificar se servidor está respondendo

```powershell
$response = Invoke-WebRequest -Uri "http://localhost:8080/api/ping" -UseBasicParsing
$response.Content
```

Deve retornar:
```json
{"message":"Hello from Express server v2!","timestamp":"2025-10-21T...","python_available":true}
```

### 2. Verificar se túnel está expondo corretamente

```powershell
# Substitua pela sua URL
$tunnelUrl = "https://currencies-devices-intersection-malpractice.trycloudflare.com"

$response = Invoke-WebRequest -Uri "$tunnelUrl/api/ping" -UseBasicParsing
$response.Content
```

Deve retornar a mesma coisa acima.

### 3. Verificar CORS headers

```powershell
$tunnelUrl = "https://currencies-devices-intersection-malpractice.trycloudflare.com"

$response = Invoke-WebRequest -Uri "$tunnelUrl/api/scraping" `
  -Method OPTIONS `
  -Headers @{ "Origin" = "https://19360d17.melhorcarro-front.pages.dev" } `
  -UseBasicParsing

$response.Headers
```

Procure por headers como:
- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type, Authorization`

### 4. Testar POST de scraping (simples)

```powershell
$tunnelUrl = "https://currencies-devices-intersection-malpractice.trycloudflare.com"
$body = @{
    cidade = "belo-horizonte"
    cidadeUf = "mg-belo-horizonte"
    cidadeMl = "belo-horizonte-minas-gerais"
    cidadeCodigo = "2700"
    anoMin = "2014"
    anoMax = "2025"
    precoMin = "0"
    precoMax = "20000"
    portals = @()
} | ConvertTo-Json

$response = Invoke-WebRequest -Uri "$tunnelUrl/api/scraping" `
  -Method POST `
  -Headers @{ 
    "Content-Type" = "application/json"
    "Origin" = "https://19360d17.melhorcarro-front.pages.dev"
  } `
  -Body $body `
  -UseBasicParsing `
  -TimeoutSec 120

$response.Content | ConvertFrom-Json | ConvertTo-Json
```

## Verificar Logs do Servidor

Olhe para o terminal onde você rodou `npm run dev`:

```
[SCRAPING] Requisição recebida
[SCRAPING] Método: POST
[SCRAPING] Headers: { ... }
[SCRAPING] Filtros recebidos: { cidade: "belo-horizonte", ... }
```

## Problemas Comuns

### ❌ "Falha ao executar scraping"

**Possíveis causas:**

1. **CORS bloqueado**
   - Verificar se F12 → Network → POST /api/scraping mostra erro CORS
   - Solução: Certificar que `cors({ origin: "*" })` está no server/index.ts

2. **Python não instalado**
   ```powershell
   python --version
   ```
   - Se não funcionar, instalar: https://www.python.org/

3. **Scraper.py não encontrado**
   - Arquivo deve estar em: `server/scraper/car_scraper.py`
   - Verificar com: `Test-Path "server/scraper/car_scraper.py"`

4. **Timeout (>30s)**
   - Scraper demorou muito (websites lentos)
   - Normal para scraping de múltiplos portals
   - Aumentar timeout do cliente se necessário

### ❌ "Cloudflare Tunnel não está respondendo"

1. **Verificar se túnel está ativo**
   ```powershell
   # Olhar no terminal onde rodou:
   # cloudflared tunnel --url http://localhost:8080
   ```
   - Se ver erros, restartar o comando

2. **Verificar URL do túnel**
   - A URL muda a cada execução
   - Sempre copiar a URL mais recente

3. **CORS preflight (OPTIONS) failing**
   - O Cloudflare Tunnel pode bloquear OPTIONS
   - Solução: Usar a flag `--remove-http-headers` (avançado)
   - Ou usar [Named Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/)

## Próximas Etapas

Se os testes acima funcionarem mas o frontend ainda falhar:

1. **Abrir F12 (Developer Tools)**
2. **Ir para Network tab**
3. **Clicar em "Buscar Carros"**
4. **Procurar pela requisição POST /api/scraping**
5. **Verificar:**
   - Status (200, 400, 500?)
   - Response body (erro específico?)
   - Headers (CORS headers presentes?)

## Referências

- [Cloudflare Tunnel Docs](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/)
- [CORS MDN Docs](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS)
- [Express CORS Package](https://github.com/expressjs/cors)
