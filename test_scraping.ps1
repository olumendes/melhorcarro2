#!/usr/bin/env pwsh

param(
    [Parameter(Mandatory=$false)]
    [string]$TunnelUrl = "http://localhost:8080",
    [Parameter(Mandatory=$false)]
    [int]$TimeoutSeconds = 120
)

# Color codes
$GREEN = [char]0x2705
$RED = [char]0x274C
$YELLOW = [char]0x26A0
$INFO = [char]0x2139

Write-Host ""
Write-Host "🔍 Teste de Scraping - Cloudflare Tunnel" -ForegroundColor Cyan
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""

# Validate URL
if (-not ($TunnelUrl -match "^https?://")) {
    Write-Host "$RED URL inválida. Use http://localhost:8080 ou https://seu-tunnel-url.trycloudflare.com" -ForegroundColor Red
    exit 1
}

# Test 1: Check if server is reachable
Write-Host "1️⃣  Testando conexão com servidor..."
Write-Host "   URL: $TunnelUrl" -ForegroundColor Gray

try {
    $response = Invoke-WebRequest -Uri "$TunnelUrl/api/ping" `
        -UseBasicParsing `
        -TimeoutSec 10 `
        -ErrorAction Stop
    
    $pingData = $response.Content | ConvertFrom-Json
    Write-Host "$GREEN Servidor respondendo!" -ForegroundColor Green
    Write-Host "   Resposta: $($pingData.message)" -ForegroundColor Gray
    Write-Host "   Timestamp: $($pingData.timestamp)" -ForegroundColor Gray
}
catch {
    Write-Host "$RED Servidor não respondeu!" -ForegroundColor Red
    Write-Host "   Erro: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host ""
    Write-Host "   $INFO Verificar se:" -ForegroundColor Yellow
    Write-Host "   - Servidor local está rodando: npm run dev" -ForegroundColor Gray
    Write-Host "   - Cloudflare Tunnel está ativo (se usando URL remota)" -ForegroundColor Gray
    Write-Host "   - URL do túnel está correta" -ForegroundColor Gray
    exit 1
}

Write-Host ""

# Test 2: Check CORS headers
Write-Host "2️⃣  Testando headers CORS..."

try {
    $response = Invoke-WebRequest -Uri "$TunnelUrl/api/scraping" `
        -Method OPTIONS `
        -Headers @{ 
            "Origin" = "https://test.pages.dev"
            "Access-Control-Request-Method" = "POST"
            "Access-Control-Request-Headers" = "Content-Type"
        } `
        -UseBasicParsing `
        -TimeoutSec 10 `
        -ErrorAction Stop
    
    $corsHeader = $response.Headers["Access-Control-Allow-Origin"]
    if ($corsHeader) {
        Write-Host "$GREEN CORS configurado!" -ForegroundColor Green
        Write-Host "   Allow-Origin: $corsHeader" -ForegroundColor Gray
    } else {
        Write-Host "$YELLOW CORS headers não encontrados (pode ser um aviso)" -ForegroundColor Yellow
    }
}
catch {
    Write-Host "$YELLOW Erro no CORS preflight (pode não ser crítico)" -ForegroundColor Yellow
    Write-Host "   Erro: $($_.Exception.Message)" -ForegroundColor Gray
}

Write-Host ""

# Test 3: Test actual scraping request
Write-Host "3️⃣  Testando requisição de scraping..."
Write-Host "   Isso pode levar alguns minutos..." -ForegroundColor Gray

$payload = @{
    cidade = "belo-horizonte"
    cidadeUf = "mg-belo-horizonte"
    cidadeMl = "belo-horizonte-minas-gerais"
    cidadeCodigo = "2700"
    anoMin = "2014"
    anoMax = "2025"
    precoMin = "0"
    precoMax = "20000"
    kmMin = ""
    kmMax = ""
    marca = ""
    modelo = ""
    carroceria = ""
    historico = $false
    vistoriado = $false
    combustivel = ""
    portas = ""
    transmissao = ""
    cor = ""
    motor = ""
    direcao = ""
    tracao = ""
    aceita_troca = $false
    blindado = $false
    versao = ""
    tipo_veiculo = ""
    situacao = ""
    portals = @()
} | ConvertTo-Json

try {
    $stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
    
    $response = Invoke-WebRequest -Uri "$TunnelUrl/api/scraping" `
        -Method POST `
        -Headers @{ "Content-Type" = "application/json" } `
        -Body $payload `
        -UseBasicParsing `
        -TimeoutSec $TimeoutSeconds `
        -ErrorAction Stop
    
    $stopwatch.Stop()
    
    $data = $response.Content | ConvertFrom-Json
    
    if ($data.success) {
        Write-Host "$GREEN Scraping bem-sucedido!" -ForegroundColor Green
        Write-Host "   Carros encontrados: $($data.count)" -ForegroundColor Gray
        Write-Host "   Tempo total: $($stopwatch.ElapsedMilliseconds)ms" -ForegroundColor Gray
        
        if ($data.fallback) {
            Write-Host "   $YELLOW Usando dados de fallback (offline)" -ForegroundColor Yellow
        }
        
        if ($data.data -and $data.data.Count -gt 0) {
            Write-Host ""
            Write-Host "   Amostra de resultado:" -ForegroundColor Gray
            $firstCar = $data.data[0]
            Write-Host "   - Nome: $($firstCar['Nome do Carro'])" -ForegroundColor Gray
            Write-Host "   - Valor: $($firstCar['Valor'])" -ForegroundColor Gray
            Write-Host "   - Portal: $($firstCar['Portal'])" -ForegroundColor Gray
        }
    } else {
        Write-Host "$RED Scraping falhou!" -ForegroundColor Red
        Write-Host "   Erro: $($data.error)" -ForegroundColor Red
        Write-Host "   Mensagem: $($data.message)" -ForegroundColor Red
    }
}
catch {
    Write-Host "$RED Erro na requisição de scraping!" -ForegroundColor Red
    Write-Host "   Status: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host "   Erro: $($_.Exception.Message)" -ForegroundColor Red
    
    try {
        $errorContent = $_.Exception.Response.Content.ReadAsStream() | ForEach-Object { [System.IO.StreamReader]::new($_).ReadToEnd() }
        if ($errorContent) {
            Write-Host "   Detalhes: $errorContent" -ForegroundColor Red
        }
    } catch {}
    
    Write-Host ""
    Write-Host "   $INFO Possíveis causas:" -ForegroundColor Yellow
    Write-Host "   - Python 3.12+ não instalado" -ForegroundColor Gray
    Write-Host "   - Arquivo scraper não encontrado: server/scraper/car_scraper.py" -ForegroundColor Gray
    Write-Host "   - Timeout de rede (websites lentos)" -ForegroundColor Gray
}

Write-Host ""
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""

# Test 4: Recommendations
Write-Host "📋 Próximas ações:" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Se todos os testes passaram:" -ForegroundColor Gray
Write-Host "  1. Frontend em Cloudflare Pages deve funcionar" -ForegroundColor Gray
Write-Host "  2. Verificar console (F12) para erros específicos" -ForegroundColor Gray
Write-Host ""
Write-Host "  Se algum teste falhou:" -ForegroundColor Gray
Write-Host "  1. Ler mensagem de erro acima" -ForegroundColor Gray
Write-Host "  2. Verificar arquivo DEBUG_TUNNEL.md para mais detalhes" -ForegroundColor Gray
Write-Host "  3. Garantir que Python, Node e cloudflared estão instalados" -ForegroundColor Gray
Write-Host ""
