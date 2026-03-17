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

.PARAMETER Logs
    Tail logs from all services after starting.

.EXAMPLE
    .\scripts\dev.ps1                   # Normal start / resume
    .\scripts\dev.ps1 -Rebuild          # Force image rebuild then start
    .\scripts\dev.ps1 -Clean            # Clear caches then start
    .\scripts\dev.ps1 -Clean -Rebuild   # Full clean rebuild
    .\scripts\dev.ps1 -Down             # Stop containers
    .\scripts\dev.ps1 -Reset            # Wipe database and restart fresh
    .\scripts\dev.ps1 -Logs             # Start and tail logs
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

$ComposeFile = "docker-compose.dev.yml"
$Root = Split-Path $PSScriptRoot -Parent

function Write-Step  { param($msg) Write-Host "" ; Write-Host "  --> $msg" -ForegroundColor Cyan }
function Write-Ok    { param($msg) Write-Host "  OK  $msg" -ForegroundColor Green }
function Write-Warn  { param($msg) Write-Host "  !   $msg" -ForegroundColor Yellow }
function Write-Fatal { param($msg) Write-Host "" ; Write-Host "  ERR $msg" -ForegroundColor Red ; exit 1 }
function Write-Sep   { Write-Host "  +--------------------------------------------------+" -ForegroundColor Green }
function Write-Row   { param($msg) Write-Host "  |  $msg" -ForegroundColor Green }

Push-Location $Root

# --- Check Docker is running -------------------------------------------------
Write-Step "Checking Docker..."
docker info 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Warn "Docker Desktop is not running. Waiting up to 60 seconds..."
    $waited = 0
    $dockerReady = $false
    while ($waited -lt 60) {
        Start-Sleep -Seconds 5
        $waited += 5
        docker info 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) { $dockerReady = $true; break }
        Write-Host "  ... ${waited}s" -ForegroundColor DarkGray
    }
    if (-not $dockerReady) {
        Write-Fatal "Docker did not start in time. Please launch Docker Desktop and retry."
    }
}
Write-Ok "Docker is running."

# --- --down ------------------------------------------------------------------
if ($Down) {
    Write-Step "Stopping containers..."
    docker compose -f $ComposeFile down
    Write-Ok "Containers stopped. Database volumes preserved."
    Pop-Location
    exit 0
}

# --- --reset -----------------------------------------------------------------
if ($Reset) {
    Write-Warn "RESET: This will DELETE all database data and uploaded files."
    $confirm = Read-Host "  Type 'yes' to confirm"
    if ($confirm -ne "yes") {
        Write-Host "  Aborted." -ForegroundColor Yellow
        Pop-Location
        exit 0
    }
    Write-Step "Removing containers and volumes..."
    docker compose -f $ComposeFile down -v
    Write-Ok "All containers and volumes removed."
    $Rebuild = $true
}

# --- --clean -----------------------------------------------------------------
if ($Clean) {
    Write-Step "Clearing build caches..."

    $viteCacheDir = Join-Path $Root "apps\web\node_modules\.vite"
    if (Test-Path $viteCacheDir) {
        Remove-Item -Recurse -Force $viteCacheDir
        Write-Ok "Removed apps/web/node_modules/.vite"
    }

    $tsBuildInfos = @(Get-ChildItem -Path $Root -Filter "*.tsbuildinfo" -Recurse -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -notmatch "node_modules" })
    foreach ($f in $tsBuildInfos) {
        Remove-Item -Force $f.FullName
    }
    if ($tsBuildInfos.Count -gt 0) {
        Write-Ok "Removed $($tsBuildInfos.Count) .tsbuildinfo file(s)"
    }

    $dangling = docker images -q --filter "dangling=true" 2>$null
    if ($dangling) {
        docker image prune -f | Out-Null
        Write-Ok "Pruned dangling Docker images"
    }

    docker builder prune -f | Out-Null
    Write-Ok "Pruned Docker build cache"

    $Rebuild = $true
}

# --- Detect first-time run ---------------------------------------------------
$volumeList = docker volume ls --format "{{.Name}}" 2>$null
$firstRun = ($volumeList -notmatch "constellia_postgres_data")

if ($firstRun) {
    Write-Host ""
    Write-Host "  First-time setup detected -- database will be created and seeded." -ForegroundColor Magenta
    $Rebuild = $true
}

# --- Start stack -------------------------------------------------------------
Write-Step "Starting Constellia dev stack..."

if ($Rebuild -and $Clean) {
    # --renew-anon-volumes recreates node_modules volumes from the fresh image
    Write-Host "  Running: docker compose -f $ComposeFile up -d --build --renew-anon-volumes" -ForegroundColor DarkGray
    docker compose -f $ComposeFile up -d --build --renew-anon-volumes
} elseif ($Rebuild) {
    Write-Host "  Running: docker compose -f $ComposeFile up -d --build" -ForegroundColor DarkGray
    docker compose -f $ComposeFile up -d --build
} else {
    Write-Host "  Running: docker compose -f $ComposeFile up -d" -ForegroundColor DarkGray
    docker compose -f $ComposeFile up -d
}

if ($LASTEXITCODE -ne 0) {
    Write-Fatal "docker compose up failed. Run with -Logs or check: docker compose -f $ComposeFile logs"
}

# --- Health check ------------------------------------------------------------
Write-Step "Waiting for server to be ready..."
$healthUrl = "http://localhost:3000/health"
$ready = $false
for ($i = 1; $i -le 30; $i++) {
    Start-Sleep -Seconds 2
    $elapsed = $i * 2
    try {
        $resp = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
        if ($resp.StatusCode -eq 200) { $ready = $true; break }
    } catch {}
    Write-Host "  ... ${elapsed}s" -ForegroundColor DarkGray
}

Write-Host ""
if ($ready) {
    Write-Sep
    Write-Row "Constellia is running!"
    Write-Sep
    Write-Row "Open in browser  -->  http://localhost:5173  (web client + HMR)"
    Write-Row "API server       -->  http://localhost:3000  (REST / WS only)"
    Write-Row "Health check     -->  http://localhost:3000/health"
    Write-Row "DB (direct)      -->  localhost:5432  (user: constellia)"
    if ($firstRun) {
        Write-Sep
        Write-Row "Default login:  admin@example.com"
        Write-Row "Password:       dev-password-123"
    }
    Write-Sep
} else {
    Write-Warn "Server did not respond within 60 seconds."
    Write-Host "  Check logs: docker compose -f $ComposeFile logs server" -ForegroundColor DarkGray
}

# --- Tail logs ---------------------------------------------------------------
if ($Logs) {
    Write-Step "Tailing logs (Ctrl+C to stop)..."
    docker compose -f $ComposeFile logs -f
}

Pop-Location
