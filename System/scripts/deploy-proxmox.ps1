<#
.SYNOPSIS
  Safely automates deployment of ADAPT iPaaS + Go Mapper + public HTTPS link onto Proxmox VM/LXC.

.USAGE
  cd System
  .\scripts\deploy-proxmox.ps1
  # Or target a specific VM/LXC IP inside Proxmox:
  .\scripts\deploy-proxmox.ps1 -HostIp 192.168.28.240
#>
param(
  [string]$HostIp = "192.168.28.235",
  [string]$User = "root",
  [string]$RemoteDir = "/opt/adapt-ipaas"
)

$ErrorActionPreference = "Stop"
$SystemDir = Split-Path -Parent $PSScriptRoot
$EnvProdPath = Join-Path $SystemDir "apps\adapt-ipaas\.env.production"
$EnvLocalPath = Join-Path $SystemDir "apps\adapt-ipaas\.env.local"
$EnvExamplePath = Join-Path $SystemDir "apps\adapt-ipaas\.env.production.example"

Write-Host "`n=== ADAPT iPaaS Safe Automated Proxmox Deployer ===" -ForegroundColor Cyan

# 1. Fast TCP check on port 22 (3s timeout)
Write-Host "[1/6] Checking SSH connectivity to ${HostIp}:22..." -ForegroundColor Yellow
$tcp = New-Object System.Net.Sockets.TcpClient
$iar = $tcp.BeginConnect($HostIp, 22, $null, $null)
if (-not $iar.AsyncWaitHandle.WaitOne(3000, $false)) {
  $tcp.Close()
  Write-Host "ERROR: Cannot reach ${HostIp}:22 (timed out)." -ForegroundColor Red
  Write-Host "Connect to your school LAN/VPN first, then re-run this script." -ForegroundColor Gray
  exit 1
}
$tcp.EndConnect($iar)
$tcp.Close()
Write-Host "  -> Reachable!" -ForegroundColor Green

# 2. ITRO Proxmox Safety Gate: never install Docker directly on Proxmox VE host
Write-Host "[2/6] Checking host type (Proxmox safety check)..." -ForegroundColor Yellow
$probeCmd = "if command -v pveversion >/dev/null 2>&1; then echo IS_PVE_HOST; qm list 2>/dev/null || true; pct list 2>/dev/null || true; else echo IS_GUEST_OR_LINUX; fi"
$probeOut = ssh -o StrictHostKeyChecking=accept-new "${User}@${HostIp}" $probeCmd
if ($probeOut -match "IS_PVE_HOST") {
  Write-Host "`nSTOPPED SAFELY: $HostIp is the Proxmox VE hypervisor host!" -ForegroundColor Red
  Write-Host "Do NOT install Docker on ITRO's Proxmox host itself." -ForegroundColor Yellow
  Write-Host "`nExisting VMs / LXCs on ${HostIp}:" -ForegroundColor Cyan
  $probeOut | Where-Object { $_ -ne "IS_PVE_HOST" } | ForEach-Object { Write-Host "  $_" }
  Write-Host "`nNext step: Create/pick an Ubuntu or Debian VM/LXC in Proxmox (https://${HostIp}:8006)," -ForegroundColor White
  Write-Host "then re-run with its IP:  .\scripts\deploy-proxmox.ps1 -HostIp <VM_OR_LXC_IP>" -ForegroundColor Green
  exit 1
}
Write-Host "  -> Safe Linux guest confirmed (not Proxmox hypervisor)." -ForegroundColor Green

# 3. Prepare apps/adapt-ipaas/.env.production if missing
Write-Host "[3/6] Preparing production environment config..." -ForegroundColor Yellow
if (-not (Test-Path $EnvProdPath)) {
  if (Test-Path $EnvLocalPath) {
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $jwtSecret = [System.BitConverter]::ToString($bytes).Replace("-", "").ToLower()

    $lines = Get-Content $EnvLocalPath | ForEach-Object {
      if ($_ -match "^(IHOMIS_WEBHOOK_URL|WAH_WEBHOOK_URL)=") { "# $_ (disabled for production fallback)" }
      elseif ($_ -match "^(NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_ANON_KEY)=") { "# $_ (Supabase removed - using MongoDB)" }
      else { $_ }
    }
    if (-not ($lines | Where-Object { $_ -match "^MONGODB_URI=" })) {
      $lines += ""
      $lines += "MONGODB_URI=mongodb://mongo:27017"
      $lines += "MONGODB_DB_NAME=adapt_ipaas"
    }
    $lines += ""
    $lines += "JWT_SECRET=$jwtSecret"
    $lines += "COOKIE_SECURE=false"
    Set-Content -Path $EnvProdPath -Value $lines -Encoding UTF8
    Write-Host "  -> Generated apps/adapt-ipaas/.env.production from .env.local (with random JWT_SECRET)." -ForegroundColor Green
  } else {
    Copy-Item $EnvExamplePath $EnvProdPath
    Write-Host "ERROR: Created apps/adapt-ipaas/.env.production from template. Fill in your API keys and re-run." -ForegroundColor Red
    exit 1
  }
} else {
  Write-Host "  -> Using existing apps/adapt-ipaas/.env.production." -ForegroundColor Green
}

# Detect tunnel profile (custom domain if TUNNEL_TOKEN is set, else zero-config quick tunnel)
$tunnelProfile = "tunnel-quick"
if (Select-String -Path $EnvProdPath -Pattern "^TUNNEL_TOKEN=\S+" -Quiet) {
  $tunnelProfile = "tunnel-custom"
  Write-Host "  -> Custom Cloudflare Tunnel token detected (profile: tunnel-custom)." -ForegroundColor Cyan
} else {
  Write-Host "  -> No TUNNEL_TOKEN set; using instant Quick Tunnel link (profile: tunnel-quick)." -ForegroundColor Cyan
}

# 4. Sync System/ files to remote VM via compressed tar over SSH
Write-Host "[4/6] Syncing adapt-ipaas files to ${User}@${HostIp}:${RemoteDir}..." -ForegroundColor Yellow
ssh "${User}@${HostIp}" "mkdir -p ${RemoteDir}/System"
Push-Location $SystemDir
try {
  tar -czf - `
    --exclude="node_modules" `
    --exclude=".next" `
    --exclude=".turbo" `
    --exclude=".git" `
    --exclude="*.exe" `
    --exclude="*.exe~" `
    --exclude="*.docx" `
    --exclude="*.pdf" `
    --exclude="*.xlsx" `
    --exclude="*.zip" `
    --exclude="diagrams" `
    --exclude="AIConsultationForDiagrams" `
    --exclude="database" `
    --exclude="build_assets" `
    --exclude="apps/ihomis/src" `
    --exclude="apps/wah-hospital/src" `
    --exclude=".env" `
    --exclude=".env.*" `
    --exclude="**/.env*" `
    . | ssh "${User}@${HostIp}" "tar -xzf - -C ${RemoteDir}/System"
} finally {
  Pop-Location
}
scp $EnvProdPath "${User}@${HostIp}:${RemoteDir}/System/apps/adapt-ipaas/.env.production" | Out-Null
Write-Host "  -> Synced cleanly." -ForegroundColor Green

# 5. Install Docker if missing, build & start containers
Write-Host "[5/6] Building and starting adapt-ipaas + go-mapper + tunnel on ${HostIp}..." -ForegroundColor Yellow
$remoteDeploy = @"
set -e
if ! command -v docker >/dev/null 2>&1; then
  apt-get update && apt-get install -y curl ca-certificates
  curl -fsSL https://get.docker.com | sh
fi
cd ${RemoteDir}/System
docker compose --profile ${tunnelProfile} up -d --build
docker compose --profile ${tunnelProfile} ps
"@
ssh "${User}@${HostIp}" $remoteDeploy

# 6. Print shareable links for teammates
Write-Host "[6/6] Fetching live teammate link..." -ForegroundColor Yellow
if ($tunnelProfile -eq "tunnel-quick") {
  $publicUrl = $null
  for ($i = 0; $i -lt 12; $i++) {
    $logs = ssh "${User}@${HostIp}" "cd ${RemoteDir}/System && docker compose logs --no-color tunnel-quick 2>&1"
    $match = [regex]::Match(($logs -join "`n"), "https://[a-z0-9-]+\.trycloudflare\.com")
    if ($match.Success) {
      $publicUrl = $match.Value
      break
    }
    Start-Sleep -Seconds 2
  }
  Write-Host "`n=== DEPLOYMENT COMPLETE ===" -ForegroundColor Green
  Write-Host "School LAN URL : http://${HostIp}:3000" -ForegroundColor White
  if ($publicUrl) {
    Write-Host "Shareable Link : $publicUrl" -ForegroundColor Cyan
  } else {
    Write-Host "Shareable Link : Run 'ssh ${User}@${HostIp} `"cd ${RemoteDir}/System && docker compose logs tunnel-quick`"' to see the URL." -ForegroundColor Yellow
  }
} else {
  Write-Host "`n=== DEPLOYMENT COMPLETE ===" -ForegroundColor Green
  Write-Host "School LAN URL : http://${HostIp}:3000" -ForegroundColor White
  Write-Host "Custom Link    : Active via your Cloudflare Zero Trust tunnel domain." -ForegroundColor Cyan
}
