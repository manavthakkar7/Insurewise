# Shares the running Insurewise app on a public HTTPS link (Cloudflare quick tunnel), e.g. to try it on a phone.
# Needs start.ps1 to be running (backend on :8080). Builds the frontend, serves it on :4173 with /api proxied
# to :8080, then opens a trycloudflare.com tunnel to it.
# Usage:  powershell -ExecutionPolicy Bypass -File .\share.ps1   [-NoBuild]
# Stop sharing: .\stop.ps1 -ShareOnly   (plain .\stop.ps1 stops everything, sharing included)
# The link changes every time this runs and only works while this computer is awake and online.
param([switch]$NoBuild)
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')

& "$root\stop.ps1" -ShareOnly -Quiet
$logs = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logs | Out-Null

try { Invoke-WebRequest -UseBasicParsing http://localhost:8080/api/health -TimeoutSec 3 | Out-Null }
catch { Write-Warning 'The backend is not answering on :8080. Run .\start.ps1 first.' }

# cloudflared: use one on PATH, else download the portable exe into %USERPROFILE%\tools
$cf = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $cf) {
  $tools = Join-Path $env:USERPROFILE 'tools'
  $cf = Join-Path $tools 'cloudflared.exe'
  if (-not (Test-Path $cf)) {
    Write-Host 'Downloading cloudflared...'
    New-Item -ItemType Directory -Force $tools | Out-Null
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest -UseBasicParsing -OutFile $cf 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe'
  }
}

if (-not $NoBuild -or -not (Test-Path "$root\frontend\dist\index.html")) {
  Write-Host 'Building the frontend (npm run build)...'
  Push-Location "$root\frontend"; cmd /c 'npm run build > NUL 2>&1'; $ok = $LASTEXITCODE -eq 0; Pop-Location
  if (-not $ok) { throw 'Frontend build failed (run npm run build in frontend to see why)' }
}

$node = (Get-Command node).Source
$web = Start-Process -FilePath $node -ArgumentList 'serve-public.mjs' -WorkingDirectory "$root\frontend" -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput "$logs\serve-public.log" -RedirectStandardError "$logs\serve-public.err.log"
$tunnelLog = Join-Path $logs 'tunnel.log'
Remove-Item $tunnelLog -ErrorAction SilentlyContinue
$tun = Start-Process -FilePath $cf -ArgumentList 'tunnel', '--no-autoupdate', '--url', 'http://localhost:4173', '--logfile', "`"$tunnelLog`"" `
  -WindowStyle Hidden -PassThru -RedirectStandardOutput "$logs\tunnel.out.log" -RedirectStandardError "$logs\tunnel.err.log"

$url = $null
for ($i = 0; $i -lt 60 -and -not $url; $i++) {
  Start-Sleep -Seconds 1
  foreach ($f in $tunnelLog, "$logs\tunnel.err.log") {
    if (Test-Path $f) { $m = Select-String -Path $f -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1; if ($m) { $url = $m.Matches[0].Value } }
  }
}
@{ web = $web.Id; tunnel = $tun.Id; url = $url } | ConvertTo-Json | Set-Content "$root\.share.json"
Write-Host "Static server PID $($web.Id) -> http://localhost:4173"
Write-Host "Tunnel        PID $($tun.Id) (logs\tunnel.log)"
if ($url) { Write-Host ''; Write-Host "Public link: $url"; Write-Host 'Sign in with the developer login (Google sign-in only works on localhost).' }
else { Write-Warning 'No tunnel URL yet; check logs\tunnel.log' }
