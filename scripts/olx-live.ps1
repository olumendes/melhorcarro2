# Starts the OLX live server and a free Cloudflare quick tunnel, then
# registers the current URL with MelhorCarro. The URL changes every restart,
# so this script sends it again every 45 seconds. No Pages redeploy is needed.
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")

function Find-Python {
  $candidates = @(
    @{ Exe = "py"; Args = @("-3.12") },
    @{ Exe = "py"; Args = @("-3") },
    @{ Exe = "python"; Args = @() }
  )
  foreach ($candidate in $candidates) {
    try {
      & $candidate.Exe @($candidate.Args + @("-c", "import encodings"))
      if ($LASTEXITCODE -eq 0) { return $candidate }
    } catch {
      continue
    }
  }
  throw "Nenhum Python funcional. Instale Python 3.12."
}

$python = Find-Python
$server = Start-Process -FilePath $python.Exe -ArgumentList ($python.Args + @("scripts\olx_collector.py", "--serve", "8787")) -PassThru -WindowStyle Hidden
try {
  $cloudflared = Get-Command cloudflared -ErrorAction SilentlyContinue
  if (-not $cloudflared) { throw "cloudflared nao esta no PATH. Instale com: winget install --id Cloudflare.cloudflared -e" }
  $tunnel = Start-Process -FilePath $cloudflared.Source -ArgumentList @("tunnel", "--url", "http://127.0.0.1:8787") -PassThru -RedirectStandardError "scripts\olx-tunnel.log" -WindowStyle Hidden
  $url = $null
  for ($i = 0; $i -lt 40 -and -not $url; $i++) {
    Start-Sleep -Seconds 1
    if (Test-Path "scripts\olx-tunnel.log") {
      $match = Select-String -Path "scripts\olx-tunnel.log" -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" | Select-Object -Last 1
      if ($match) { $url = $match.Matches[0].Value }
    }
  }
  if (-not $url) { throw "O tunel nao publicou uma URL. Veja scripts\olx-tunnel.log" }
  Write-Host "OLX ao vivo em $url"
  while ($true) {
    if ($tunnel.HasExited -or $server.HasExited) { throw "O servidor ou o tunel encerrou." }
    & $python.Exe @($python.Args + @("scripts\olx_collector.py", "--register-tunnel", $url))
    if ($LASTEXITCODE -ne 0) { Write-Host "Falha ao registrar o tunel." }
    Start-Sleep -Seconds 45
  }
} finally {
  if ($server -and -not $server.HasExited) { Stop-Process -Id $server.Id -Force }
  if ($tunnel -and -not $tunnel.HasExited) { Stop-Process -Id $tunnel.Id -Force }
}
