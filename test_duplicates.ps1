#!/usr/bin/env pwsh

param(
    [Parameter(Mandatory=$false)]
    [string]$TunnelUrl = "http://localhost:8080",
    [Parameter(Mandatory=$false)]
    [int]$TimeoutSeconds = 120
)

Write-Host ""
Write-Host "🔍 Teste de Duplicatas - Scraping Results" -ForegroundColor Cyan
Write-Host "━━━━━━━━━━━��━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""

# Validate URL
if (-not ($TunnelUrl -match "^https?://")) {
    Write-Host "❌ URL inválida. Use http://localhost:8080 ou https://seu-tunnel.trycloudflare.com" -ForegroundColor Red
    exit 1
}

# Build scraping request payload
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

Write-Host "📡 Fazendo requisição de scraping..." -ForegroundColor Yellow
Write-Host "   URL: $TunnelUrl/api/scraping" -ForegroundColor Gray
Write-Host "   Timeout: ${TimeoutSeconds}s" -ForegroundColor Gray
Write-Host ""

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
    
    if (-not $data.success) {
        Write-Host "❌ Scraping falhou!" -ForegroundColor Red
        Write-Host "   Erro: $($data.error)" -ForegroundColor Red
        Write-Host "   Mensagem: $($data.message)" -ForegroundColor Red
        exit 1
    }
    
    $cars = $data.data
    $totalCount = $data.count
    
    Write-Host "✅ Scraping bem-sucedido!" -ForegroundColor Green
    Write-Host "   Total de carros: $totalCount" -ForegroundColor Gray
    Write-Host "   Tempo: $($stopwatch.ElapsedMilliseconds)ms" -ForegroundColor Gray
    Write-Host ""
    
    if ($totalCount -eq 0) {
        Write-Host "⚠️  Nenhum carro encontrado - não é possível testar duplicatas" -ForegroundColor Yellow
        exit 0
    }
    
    # Análise de duplicatas
    Write-Host "🔎 Analisando duplicatas..." -ForegroundColor Cyan
    Write-Host ""
    
    # Verificar por ID
    $idCounts = @{}
    $nameCounts = @{}
    
    foreach ($car in $cars) {
        $id = $car.id
        $name = $car["Nome do Carro"]
        
        if ($idCounts.ContainsKey($id)) {
            $idCounts[$id] += 1
        } else {
            $idCounts[$id] = 1
        }
        
        if ($nameCounts.ContainsKey($name)) {
            $nameCounts[$name] += 1
        } else {
            $nameCounts[$name] = 1
        }
    }
    
    # Verificar duplicatas por ID
    Write-Host "📊 Verificação por ID:" -ForegroundColor Cyan
    $duplicateIds = $idCounts.GetEnumerator() | Where-Object { $_.Value -gt 1 }
    
    if ($duplicateIds.Count -eq 0) {
        Write-Host "   ✅ Nenhuma duplicata por ID encontrada" -ForegroundColor Green
    } else {
        Write-Host "   ❌ Duplicatas encontradas!" -ForegroundColor Red
        foreach ($dup in $duplicateIds) {
            Write-Host "      ID '$($dup.Key)' aparece $($dup.Value)x" -ForegroundColor Red
        }
    }
    
    # Verificar duplicatas por Nome (pode ser coincidência de mesmo modelo)
    Write-Host ""
    Write-Host "📊 Verificação por Nome (potencial duplicatas):" -ForegroundColor Cyan
    $duplicateNames = $nameCounts.GetEnumerator() | Where-Object { $_.Value -gt 1 } | Sort-Object -Property Value -Descending | Select-Object -First 5
    
    if ($duplicateNames.Count -eq 0) {
        Write-Host "   ✅ Nenhum nome duplicado" -ForegroundColor Green
    } else {
        Write-Host "   ⚠️  Nomes que aparecem múltiplas vezes:" -ForegroundColor Yellow
        foreach ($dup in $duplicateNames) {
            Write-Host "      '$($dup.Key)' aparece $($dup.Value)x" -ForegroundColor Yellow
            Write-Host "      ℹ️  Nota: Pode ser coincidência (mesmo modelo/marca)" -ForegroundColor Gray
        }
    }
    
    # Estatísticas
    Write-Host ""
    Write-Host "📈 Estatísticas:" -ForegroundColor Cyan
    Write-Host "   Total de carros retornado: $totalCount" -ForegroundColor Gray
    Write-Host "   IDs únicos: $($idCounts.Count)" -ForegroundColor Gray
    Write-Host "   Nomes únicos: $($nameCounts.Count)" -ForegroundColor Gray
    
    if ($idCounts.Count -eq $totalCount) {
        Write-Host "   ✅ Taxa de unicidade de ID: 100%" -ForegroundColor Green
    } else {
        $percentage = [math]::Round(($idCounts.Count / $totalCount) * 100, 2)
        Write-Host "   ❌ Taxa de unicidade de ID: $percentage%" -ForegroundColor Red
    }
    
    # Amostras
    Write-Host ""
    Write-Host "📋 Amostra dos primeiros 5 carros:" -ForegroundColor Cyan
    for ($i = 0; $i -lt [math]::Min(5, $cars.Count); $i++) {
        $car = $cars[$i]
        Write-Host "   [$i] ID: $($car.id)" -ForegroundColor Gray
        Write-Host "       Nome: $($car['Nome do Carro'])" -ForegroundColor Gray
        Write-Host "       Valor: $($car['Valor'])" -ForegroundColor Gray
        Write-Host "       Portal: $($car['Portal'])" -ForegroundColor Gray
    }
    
}
catch {
    Write-Host "❌ Erro ao fazer requisição!" -ForegroundColor Red
    Write-Host "   Status: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host "   Erro: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""
Write-Host "✅ Teste concluído!" -ForegroundColor Green
Write-Host ""
