#!/usr/bin/env pwsh

param(
    [Parameter(Mandatory=$true, HelpMessage="Cloudflare Tunnel URL (e.g., https://remained-opened-devon-strengthen.trycloudflare.com)")]
    [string]$TunnelUrl
)

# Validate URL format
if (-not ($TunnelUrl -match "^https?://")) {
    Write-Error "Invalid URL format. Must start with http:// or https://"
    exit 1
}

Write-Host "🔗 Cloudflare Tunnel Setup for melhorcarro" -ForegroundColor Cyan
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""

# Step 1: Build with tunnel URL
Write-Host "📦 Building frontend with API base URL: $TunnelUrl" -ForegroundColor Yellow
$env:VITE_API_BASE_URL = $TunnelUrl
& npm run build:client

if ($LASTEXITCODE -ne 0) {
    Write-Error "Build failed!"
    exit 1
}

Write-Host "✅ Build complete!" -ForegroundColor Green
Write-Host ""

# Step 2: Deploy to Cloudflare Pages
Write-Host "🚀 Deploying to Cloudflare Pages..." -ForegroundColor Yellow
& wrangler pages deploy dist/spa --project-name melhorcarro-front

if ($LASTEXITCODE -ne 0) {
    Write-Error "Deployment failed!"
    exit 1
}

Write-Host ""
Write-Host "✅ Deployment complete!" -ForegroundColor Green
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""
Write-Host "📝 Next steps:" -ForegroundColor Cyan
Write-Host "1. Keep your tunnel running: cloudflared tunnel --url http://localhost:8080" -ForegroundColor Gray
Write-Host "2. Keep your dev server running: npm run dev" -ForegroundColor Gray
Write-Host "3. Visit your Cloudflare Pages URL to test" -ForegroundColor Gray
Write-Host ""
