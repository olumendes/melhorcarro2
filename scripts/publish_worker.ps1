# Usage: .\scripts\publish_worker.ps1
# Requires wrangler to be installed and authenticated (wrangler login)
if (-not (Get-Command wrangler -ErrorAction SilentlyContinue)) {
  Write-Error "wrangler not found. Install with: npm i -g wrangler"
  exit 1
}

Write-Output "Publishing Cloudflare Worker (wrangler)..."
# Use `wrangler deploy` for newer wrangler versions
$cmd = 'wrangler deploy'
try {
  $OUT = & wrangler deploy 2>&1
} catch {
  # fallback to wrangler publish if deploy not available
  try { $OUT = & wrangler publish 2>&1 } catch { $OUT = $_.Exception.Message }
}
Write-Output "--- wrangler output ---"
Write-Output $OUT

# Extract first workers.dev URL using regex
$match = Select-String -InputObject $OUT -Pattern 'https?://[A-Za-z0-9._-]+workers.dev[^\s]*' -AllMatches | ForEach-Object { $_.Matches } | Select-Object -First 1
if (-not $match) {
  Write-Error "Failed to detect workers.dev URL in wrangler output. Please check the output above."
  exit 1
}

$URL = $match.Value
$ENV_FILE = '.env.worker'
"CF_WORKER_PUBLISH_URL=$URL" | Out-File -Encoding utf8 $ENV_FILE -Force

Write-Output "Wrote $ENV_FILE with:"
Get-Content $ENV_FILE

Write-Output "To use this value in this PowerShell session run:"
Write-Output "  $env:CF_WORKER_PUBLISH_URL = '$URL'"
Write-Output "Or import the file and set in profile as needed."
Write-Output "Done. Worker URL: $URL"
