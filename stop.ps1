# Stops the Insurewise servers started by start.ps1, and the public link started by share.ps1.
# Usage:  .\stop.ps1             stop everything
#         .\stop.ps1 -ShareOnly  stop only the public link (tunnel + :4173 static server)
param([switch]$Quiet, [switch]$ShareOnly)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

# Unshare: tunnel and :4173 static server
$shareFile = Join-Path $root '.share.json'
if (Test-Path $shareFile) {
  $s = Get-Content $shareFile | ConvertFrom-Json
  foreach ($id in @($s.tunnel, $s.web)) { if ($id) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue } }
  Remove-Item $shareFile -ErrorAction SilentlyContinue
}
Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
  Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
}
if ($ShareOnly) { if (-not $Quiet) { Write-Host 'Stopped sharing.' }; return }

$pidFile = Join-Path $root '.pids.json'
if (Test-Path $pidFile) {
  $p = Get-Content $pidFile | ConvertFrom-Json
  foreach ($id in @($p.backend, $p.frontend)) { if ($id) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue } }
  Remove-Item $pidFile -ErrorAction SilentlyContinue
}
foreach ($port in 8080, 5173) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
    Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
  }
}
if (-not $Quiet) { Write-Host 'Stopped.' }
