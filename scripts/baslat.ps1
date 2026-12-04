# Reels worker'ı başlatır: Docker'ı bekler, veritabanını açar, worker çökerse yeniden başlatır.
# Elle de çalıştırılabilir:  powershell -ExecutionPolicy Bypass -File scripts\baslat.ps1
$ErrorActionPreference = 'Continue'
$kok = Split-Path -Parent $PSScriptRoot
Set-Location $kok
New-Item -ItemType Directory -Force logs | Out-Null
$log = Join-Path $kok 'logs\worker.log'

# Node (fnm) yolu
$d = Get-ChildItem "$env:APPDATA\fnm\node-versions" -Directory -ErrorAction SilentlyContinue | Where-Object Name -like 'v*' | Sort-Object Name -Descending | Select-Object -First 1
if ($d) { $env:PATH = "$($d.FullName)\installation;$env:PATH" }
$env:PATH = "$env:ProgramFiles\Docker\Docker\resources\bin;$env:PATH"

# Docker Desktop kapalıysa aç
$dd = Join-Path $env:LOCALAPPDATA 'Programs\Docker\Docker\Docker Desktop.exe'
if (-not (Get-Process 'Docker Desktop' -ErrorAction SilentlyContinue) -and (Test-Path $dd)) { Start-Process $dd }

# Docker hazır olana kadar bekle (en çok 5 dk)
for ($i = 0; $i -lt 60; $i++) {
  docker info *> $null
  if ($LASTEXITCODE -eq 0) { break }
  Start-Sleep -Seconds 5
}
docker compose up -d postgres *>> $log
npm run db:migrate *>> $log

# Worker: çökerse 30 sn sonra yeniden başlat
while ($true) {
  "[$(Get-Date -Format s)] worker başlıyor" | Add-Content $log
  npm run worker *>> $log
  "[$(Get-Date -Format s)] worker durdu (kod $LASTEXITCODE), 30 sn sonra yeniden" | Add-Content $log
  Start-Sleep -Seconds 30
}
