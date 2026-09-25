# Usage: .\scripts\publish_pages.ps1
# Builds frontend and publishes dist/spa to Cloudflare Pages using wrangler

if (-not (Get-Command wrangler -ErrorAction SilentlyContinue)) {
  Write-Error "wrangler not found. Install with: npm i -g wrangler"
  exit 1
}

$apiBase = $env:VITE_API_BASE_URL
if ($apiBase) {
  Write-Output "Building frontend with VITE_API_BASE_URL=$apiBase"
  $env:VITE_API_BASE_URL = $apiBase
} else {
  Write-Output "Building frontend without VITE_API_BASE_URL (will use relative API paths)"
}

npm run build:client

$PROJECT_NAME = 'melhorcarro-pages'
Write-Output "Publishing dist/spa to Cloudflare Pages as project: $PROJECT_NAME"
wrangler pages publish .\dist\spa --project-name $PROJECT_NAME

Write-Output "Published. Check the output above for the Pages URL."
