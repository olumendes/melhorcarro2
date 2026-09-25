<#
  scripts/setup_and_run_windows.ps1
  Usage (PowerShell, run from repository root):
    powershell -ExecutionPolicy Bypass -File .\scripts\setup_and_run_windows.ps1
  What it does:
    - ensures wrangler (installs if possible)
    - publishes Cloudflare Worker (wrangler publish) and writes .env.worker
    - sets CF_WORKER_PUBLISH_URL in the current session
    - installs npm dependencies
    - installs python dependencies via bundled install-python-deps-windows.bat or pip
    - installs the Playwright Chromium runtime
    - builds the project and starts the server (npm start)
#>

Set-StrictMode -Version Latest

function Write-ErrAndExit($msg) {
  Write-Host "ERROR: $msg" -ForegroundColor Red
  exit 1
}

Push-Location -Path (Split-Path -Path $MyInvocation.MyCommand.Definition -Parent)
# move to repo root
Set-Location ..

Write-Host "Working directory: $(Get-Location)"

# 1) Ensure npm present
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
  Write-ErrAndExit "npm not found in PATH. Please install Node.js (includes npm) and re-run. https://nodejs.org/"
}

# 2) Ensure wrangler
if (-not (Get-Command wrangler -ErrorAction SilentlyContinue)) {
  Write-Host "wrangler not found — attempting to install globally via npm (may require admin rights)..."
  try {
    npm install -g wrangler | Out-Null
  } catch {
    Write-Host "Failed to install wrangler automatically. Please install manually: npm i -g wrangler" -ForegroundColor Yellow
  }
}

if (-not (Get-Command wrangler -ErrorAction SilentlyContinue)) {
  Write-Host "Please authenticate wrangler before publishing. Run: wrangler login" -ForegroundColor Yellow
  Write-Host "If you prefer API tokens, create CF_API_TOKEN in your environment before running this script." -ForegroundColor Yellow
} else {
  Write-Host "wrangler available: $(Get-Command wrangler)."
}

# 3) Publish worker
Write-Host "Publishing Cloudflare Worker (wrangler publish). This may prompt for auth or use your API token..." -ForegroundColor Cyan
try {
  $wranglerOut = wrangler publish 2>&1
  Write-Host $wranglerOut
} catch {
  Write-Host "wrangler publish failed. If you need to login run: wrangler login" -ForegroundColor Yellow
  Write-Host "Proceeding — you can run wrangler publish manually and then re-run this script." -ForegroundColor Yellow
  $wranglerOut = ""
}

# 4) Extract workers.dev URL
$match = Select-String -InputObject $wranglerOut -Pattern 'https?://[A-Za-z0-9._-]+workers.dev[^\s]*' -AllMatches | ForEach-Object { $_.Matches } | Select-Object -First 1
if ($match) {
  $workerUrl = $match.Value
  Write-Host "Detected Worker URL: $workerUrl" -ForegroundColor Green
  $envFile = '.env.worker'
  "CF_WORKER_PUBLISH_URL=$workerUrl" | Out-File -Encoding utf8 $envFile -Force
  Write-Host "Wrote $envFile"
  # set for current session
  $env:CF_WORKER_PUBLISH_URL = $workerUrl
  Write-Host "CF_WORKER_PUBLISH_URL set for this session"
} else {
  Write-Host "No workers.dev URL detected in wrangler output." -ForegroundColor Yellow
  Write-Host "If publish succeeded, open the wrangler output and set CF_WORKER_PUBLISH_URL manually or re-run wrangler publish." -ForegroundColor Yellow
}

# 5) Install node deps
Write-Host "Installing npm dependencies..." -ForegroundColor Cyan
try {
  npm install
} catch {
  Write-ErrAndExit "npm install failed. Check errors above."
}

# 6) Install Python deps (use bundled script if present)
if (Test-Path .\install-python-deps-windows.bat) {
  Write-Host "Running bundled install-python-deps-windows.bat..." -ForegroundColor Cyan
  try {
    & .\install-python-deps-windows.bat
  } catch {
    Write-Host "Bundled Python install script failed. Falling back to pip install -r requirements.txt" -ForegroundColor Yellow
    try { pip install -r requirements.txt } catch { Write-Host "pip install failed — ensure pip is available." -ForegroundColor Yellow }
  }
} else {
  Write-Host "No bundled Windows Python installer found. Running pip install -r requirements.txt" -ForegroundColor Cyan
  try { pip install -r requirements.txt } catch { Write-Host "pip install failed — ensure pip is available." -ForegroundColor Yellow }
}

# 7) Install the Playwright browser runtime
Write-Host "Installing Playwright Chromium runtime..." -ForegroundColor Cyan
try { python -m playwright install chromium } catch { Write-Host "Playwright browser install failed." -ForegroundColor Yellow }

# 8) Build and start server
Write-Host "Building client and server... (npm run build)" -ForegroundColor Cyan
try {
  npm run build
} catch {
  Write-Host "npm run build failed — you can still try to start with npm start if dev server is fine." -ForegroundColor Yellow
}

Write-Host "Starting server (npm start). To stop press Ctrl+C in this window." -ForegroundColor Cyan
# Start server in foreground so logs are visible
npm start

Pop-Location
