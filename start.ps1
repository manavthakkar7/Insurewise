# Starts the Insurewise backend (:8080) and frontend (:5173) in the background.
# Usage:  powershell -ExecutionPolicy Bypass -File .\start.ps1   [-Rebuild]
param([switch]$Rebuild)
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

# Refresh PATH from the registry (picks up freshly installed Node/Java/Maven)
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = [Environment]::GetEnvironmentVariable('JAVA_HOME', 'User') }

# Load local.env (KEY=VALUE) into this process so the servers inherit it
$envFile = Join-Path $root 'local.env'
if (Test-Path $envFile) {
  Get-Content $envFile | Where-Object { $_ -match '^\s*[A-Za-z_][A-Za-z0-9_]*\s*=' } | ForEach-Object {
    $k, $v = $_ -split '=', 2
    Set-Item -Path ("Env:" + $k.Trim()) -Value $v.Trim()
  }
}

# Load GEMINI_API_KEY from a single-line file if the env var is not already set.
# The file lives next to start.ps1 (C:\Users\DELL\insurance-portal\.gemini-key). Never log its contents.
$keyFile = Join-Path $root '.gemini-key'
if (-not $env:GEMINI_API_KEY -and (Test-Path $keyFile)) {
  $env:GEMINI_API_KEY = (Get-Content -Path $keyFile -TotalCount 1 -ErrorAction SilentlyContinue).Trim()
}

& "$root\stop.ps1" -Quiet

$logs = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logs | Out-Null

$jar = Join-Path $root 'backend\target\insurewise-backend-1.0.1.jar'
if ($Rebuild -or -not (Test-Path $jar)) {
  Write-Host 'Building backend (mvn package)...'
  Push-Location "$root\backend"; mvn -q -DskipTests package; $ok = $?; Pop-Location
  if (-not $ok) { throw 'Backend build failed' }
}
if (-not (Test-Path "$root\frontend\node_modules")) {
  Write-Host 'Installing frontend dependencies (npm install)...'
  Push-Location "$root\frontend"; npm install --no-fund --no-audit; Pop-Location
}

$java = if ($env:JAVA_HOME -and (Test-Path "$env:JAVA_HOME\bin\java.exe")) { "$env:JAVA_HOME\bin\java.exe" } else { (Get-Command java).Source }
$node = (Get-Command node).Source

$be = Start-Process -FilePath $java -ArgumentList '-jar', "`"$jar`"" -WorkingDirectory "$root\backend" -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput "$logs\backend.log" -RedirectStandardError "$logs\backend.err.log"
$fe = Start-Process -FilePath $node -ArgumentList 'node_modules/vite/bin/vite.js', '--port', '5173' -WorkingDirectory "$root\frontend" -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput "$logs\frontend.log" -RedirectStandardError "$logs\frontend.err.log"
@{ backend = $be.Id; frontend = $fe.Id } | ConvertTo-Json | Set-Content "$root\.pids.json"

Write-Host "Backend  PID $($be.Id)  -> http://localhost:8080  (logs\backend.log)"
Write-Host "Frontend PID $($fe.Id)  -> http://localhost:5173  (logs\frontend.log)"
Write-Host 'Waiting for the backend to come up...'
for ($i = 0; $i -lt 90; $i++) {
  try { $r = Invoke-WebRequest -UseBasicParsing http://localhost:8080/api/health -TimeoutSec 2; if ($r.StatusCode -eq 200) { Write-Host 'Backend is up.'; break } } catch {}
  Start-Sleep -Seconds 1
}
Write-Host 'Open http://localhost:5173'
