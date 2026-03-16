<#
.SYNOPSIS
    Constellia development launcher.

.DESCRIPTION
    Starts the full Constellia dev stack (server, web, postgres, redis) via Docker Compose.
    Handles first-time setup automatically and cleans appropriate caches on request.

.PARAMETER Rebuild
    Force a full Docker image rebuild (--build). Use after Dockerfile or dependency changes.

.PARAMETER Clean
    Clear build caches before starting: Vite cache, tsbuildinfo files, dangling Docker images.
    Does NOT delete database volumes or uploaded files.

.PARAMETER Down
    Stop and remove containers (keeps database volumes).

.PARAMETER Reset
    WARNING: Stops containers AND deletes all Docker volumes (wipes the database).
    Used to start completely fresh.

.PARAMETER Logs
    Tail logs from all services after starting (equivalent to docker compose logs -f).

.EXAMPLE
    .\scripts\dev.ps1                   # Normal start / resume
    .\scripts\dev.ps1 -Rebuild          # Force image rebuild then start
    .\scripts\dev.ps1 -Clean            # Clear caches then start
    .\scripts\dev.ps1 -Clean -Rebuild   # Full clean rebuild
    .\scripts\dev.ps1 -Down             # Stop containers
    .\scripts\dev.ps1 -Reset            # Wipe database and restart fresh
#>

param(
    [switch]$Rebuild,
    [switch]$Clean,
    [switch]$Down,
    [switch]$Reset,
    [switch]$Logs
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Compose = "docker compose -f docker-compose.dev.yml"
$Root    = Split-Path $PSScriptRoot -Parent

function Write-Step  { param($msg) Write-Host "`n  → $msg" -ForegroundColor Cyan }
function Write-Ok    { param($msg) Write-Host "  ✓ $msg" -ForegroundColor Green }
function Write-Warn  { param($msg) Write-Host "  ! $msg" -ForegroundColor Yellow }
function Write-Fatal { param($msg) Write-Host "`n  ✗ $msg`n" -ForegroundColor Red; exit 1 }

Push-Location $Root

# ─── Ensure Docker is running ────────────────────────────────────────────────
Write-Step "Checking Docker..."
try {
    $null = docker info 2>&1
    if ($LASTEXITCODE -ne 0) { throw }
    Write-Ok "Docker is running."
} catch {
    Write-Warn "Docker Desktop is not running. Waiting up to 60 seconds..."
    $waited = 0
    while ($waited -lt 60) {
        Start-Sleep -Seconds 5
        $waited += 5
        try {
            $null = docker info 2>&1
            if ($LASTEXITCODE -eq 0) { break }
        } catch {}
        Write-Host "  ... ($waited s)" -ForegroundColor DarkGray
    }
    try {
        $null = docker info 2>&1
        if ($LASTEXITCODE -ne 0) { throw }
        Write-Ok "Docker is now running."
    } catch {
        Write-Fatal "Docker Desktop did not start in time. Please launch it manually and retry."
    }
}

# ─── --down ──────────────────────────────────────────────────────────────────
if ($Down) {
    Write-Step "Stopping containers..."
    Invoke-Expression "$Compose down"
    Write-Ok "Containers stopped. Database volumes preserved."
    Pop-Location
    exit 0
}

# ─── --reset ─────────────────────────────────────────────────────────────────
if ($Reset) {
    Write-Warn "RESET: This will DELETE all database data and uploaded files."
    $confirm = Read-Host "  Type 'yes' to confirm"
    if ($confirm -ne "yes") {
        Write-Host "  Aborted." -ForegroundColor Yellow
        Pop-Location
        exit 0
    }
    Write-Step "Removing containers and volumes..."
    Invoke-Expression "$Compose down -v"
    Write-Ok "All containers and volumes removed."
    $Rebuild = $true   # Force rebuild after reset
}

# ─── --clean: clear build caches ─────────────────────────────────────────────
if ($Clean) {
    Write-Step "Clearing build caches..."

    # Vite dev cache
    $viteCacheDir = Join-Path $Root "apps/web/node_modules/.vite"
    if (Test-Path $viteCacheDir) {
        Remove-Item -Recurse -Force $viteCacheDir
        Write-Ok "Removed apps/web/node_modules/.vite"
    }

    # TypeScript incremental build info files
    $tsBuildInfos = Get-ChildItem -Path $Root -Filter "*.tsbuildinfo" -Recurse -ErrorAction SilentlyContinue
    foreach ($f in $tsBuildInfos) {
        Remove-Item -Force $f.FullName
    }
    if ($tsBuildInfos.Count -gt 0) {
        Write-Ok "Removed $($tsBuildInfos.Count) .tsbuildinfo file(s)"
    }

    # Dangling Docker images (untagged layers from previous builds)
    $dangling = docker images -q --filter "dangling=true" 2>$null
    if ($dangling) {
        docker image prune -f | Out-Null
        Write-Ok "Pruned dangling Docker images"
    }

    # Force rebuild after clean
    $Rebuild = $true
}

# ─── Detect first-time run (no postgres volume yet) ──────────────────────────
$volumeCheck = docker volume ls --format "{{.Name}}" 2>$null | Select-String "constellia_postgres_data"
$firstRun = -not $volumeCheck

if ($firstRun) {
    Write-Host ""
    Write-Host "  ╔══════════════════════════════════════════════════════╗" -ForegroundColor Magenta
    Write-Host "  ║         First-time Constellia setup detected          ║" -ForegroundColor Magenta
    Write-Host "  ║  Database will be created and seeded automatically.   ║" -ForegroundColor Magenta
    Write-Host "  ╚══════════════════════════════════════════════════════╝" -ForegroundColor Magenta
    $Rebuild = $true
}

# ─── Start stack ─────────────────────────────────────────────────────────────
Write-Step "Starting Constellia dev stack..."

$upFlags = if ($Rebuild) { "--build" } else { "" }
$upCmd   = "$Compose up -d $upFlags".Trim()

Write-Host "  Running: $upCmd" -ForegroundColor DarkGray
Invoke-Expression $upCmd

if ($LASTEXITCODE -ne 0) {
    Write-Fatal "docker compose up failed. Check the output above for errors."
}

# ─── Wait for server health ───────────────────────────────────────────────────
Write-Step "Waiting for server to be ready..."
$healthUrl = "http://localhost:3000/health"
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 2
    try {
        $resp = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
        if ($resp.StatusCode -eq 200) {
            $ready = $true
            break
        }
    } catch {}
    Write-Host "  ... ($([int]($i * 2 + 2)) s)" -ForegroundColor DarkGray
}

Write-Host ""
if ($ready) {
    Write-Host "  ╔══════════════════════════════════════════════════════╗" -ForegroundColor Green
    Write-Host "  ║                Constellia is running!                 ║" -ForegroundColor Green
    Write-Host "  ╠══════════════════════════════════════════════════════╣" -ForegroundColor Green
    Write-Host "  ║  Web client  →  http://localhost:5173                 ║" -ForegroundColor Green
    Write-Host "  ║  API server  →  http://localhost:3000                 ║" -ForegroundColor Green
    Write-Host "  ║  Health      →  http://localhost:3000/health          ║" -ForegroundColor Green
    if ($firstRun) {
        Write-Host "  ╠══════════════════════════════════════════════════════╣" -ForegroundColor Green
        Write-Host "  ║  Default login:  admin@enhanceify.co.uk              ║" -ForegroundColor Green
        Write-Host "  ║  Password:       dev-password-change-in-production   ║" -ForegroundColor Green
    }
    Write-Host "  ╚══════════════════════════════════════════════════════╝" -ForegroundColor Green
} else {
    Write-Warn "Server did not respond to health check within 60 seconds."
    Write-Host "  Check logs with: $Compose logs server" -ForegroundColor DarkGray
}

# ─── Tail logs if requested ───────────────────────────────────────────────────
if ($Logs) {
    Write-Step "Tailing logs (Ctrl+C to stop)..."
    Invoke-Expression "$Compose logs -f"
}

Pop-Location
