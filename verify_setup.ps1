#!/usr/bin/env pwsh

# Color codes
$GREEN = [char]0x2705
$RED = [char]0x274C
$YELLOW = [char]0x26A0

Write-Host ""
Write-Host "🔍 Verificando setup do melhorcarro..." -ForegroundColor Cyan
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""

# Check 1: Node.js
Write-Host "1. Verificando Node.js..." -NoNewline
try {
    $node = node --version
    Write-Host " $GREEN $node" -ForegroundColor Green
}
catch {
    Write-Host " $RED Node.js não encontrado!" -ForegroundColor Red
    Write-Host "   Instale em: https://nodejs.org/" -ForegroundColor Gray
}

# Check 2: Python
Write-Host "2. Verificando Python..." -NoNewline
try {
    $python = python --version 2>&1
    Write-Host " $GREEN $python" -ForegroundColor Green
}
catch {
    Write-Host " $RED Python não encontrado!" -ForegroundColor Red
    Write-Host "   Instale em: https://www.python.org/" -ForegroundColor Gray
}

# Check 3: cloudflared
Write-Host "3. Verificando cloudflared..." -NoNewline
try {
    $cf = cloudflared --version 2>&1
    Write-Host " $GREEN $cf" -ForegroundColor Green
}
catch {
    Write-Host " $RED cloudflared não encontrado!" -ForegroundColor Red
    Write-Host "   Instale em: https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/" -ForegroundColor Gray
}

# Check 4: wrangler
Write-Host "4. Verificando wrangler..." -NoNewline
try {
    $wrangler = wrangler --version 2>&1
    Write-Host " $GREEN $wrangler" -ForegroundColor Green
}
catch {
    Write-Host " $RED wrangler não encontrado!" -ForegroundColor Red
    Write-Host "   Instale com: npm install -g wrangler" -ForegroundColor Gray
}

# Check 5: npm dependencies
Write-Host "5. Verificando npm dependencies..." -NoNewline
if (Test-Path "node_modules") {
    Write-Host " $GREEN Instalado" -ForegroundColor Green
} else {
    Write-Host " $YELLOW Não instalado" -ForegroundColor Yellow
    Write-Host "   Execute: npm install" -ForegroundColor Gray
}

# Check 6: Python scraper
Write-Host "6. Verificando car_scraper.py..." -NoNewline
if (Test-Path "server/scraper/car_scraper.py") {
    Write-Host " $GREEN Encontrado" -ForegroundColor Green
} else {
    Write-Host " $RED Não encontrado!" -ForegroundColor Red
    Write-Host "   Arquivo deve estar em: server/scraper/car_scraper.py" -ForegroundColor Gray
}

# Check 7: .env files
Write-Host "7. Verificando arquivos de configuração..." -NoNewline
$hasEnvLocal = Test-Path ".env.local"
Write-Host ""
Write-Host "   .env.local:" $(if ($hasEnvLocal) { "$GREEN Existe" } else { "$YELLOW Não existe (criado automaticamente)" }) -ForegroundColor $(if ($hasEnvLocal) { "Green" } else { "Yellow" })

Write-Host ""
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""
Write-Host "✅ Próximos passos:" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Terminal 1: npm run dev" -ForegroundColor Gray
Write-Host "  Terminal 2: cloudflared tunnel --url http://localhost:8080" -ForegroundColor Gray
Write-Host "  Terminal 3: .\deploy_with_tunnel.ps1 -TunnelUrl 'https://seu-url-aqui.trycloudflare.com'" -ForegroundColor Gray
Write-Host ""
