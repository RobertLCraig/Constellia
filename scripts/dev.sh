#!/usr/bin/env bash
# Constellia development launcher (Linux / macOS)
#
# Usage:
#   ./scripts/dev.sh                  Normal start / resume
#   ./scripts/dev.sh --rebuild        Force image rebuild
#   ./scripts/dev.sh --clean          Clear caches then start
#   ./scripts/dev.sh --clean --rebuild Full clean rebuild
#   ./scripts/dev.sh --down           Stop containers (keep volumes)
#   ./scripts/dev.sh --reset          Wipe database + restart fresh
#   ./scripts/dev.sh --logs           Tail logs after starting

set -euo pipefail

COMPOSE="docker compose -f docker-compose.dev.yml"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

REBUILD=0
CLEAN=0
DO_DOWN=0
RESET=0
LOGS=0

for arg in "$@"; do
  case "$arg" in
    --rebuild) REBUILD=1 ;;
    --clean)   CLEAN=1; REBUILD=1 ;;
    --down)    DO_DOWN=1 ;;
    --reset)   RESET=1; REBUILD=1 ;;
    --logs)    LOGS=1 ;;
    *) echo "Unknown flag: $arg" >&2; exit 1 ;;
  esac
done

step()  { echo -e "\n  → $*"; }
ok()    { echo -e "  ✓ $*"; }
warn()  { echo -e "  ! $*"; }
fatal() { echo -e "\n  ✗ $*\n" >&2; exit 1; }

cd "$ROOT"

# ── Check Docker ──────────────────────────────────────────────────────────────
step "Checking Docker..."
if ! docker info &>/dev/null; then
  fatal "Docker is not running. Please start Docker Desktop (or the Docker daemon) and retry."
fi
ok "Docker is running."

# ── --down ────────────────────────────────────────────────────────────────────
if [ "$DO_DOWN" -eq 1 ]; then
  step "Stopping containers..."
  $COMPOSE down
  ok "Containers stopped. Database volumes preserved."
  exit 0
fi

# ── --reset ───────────────────────────────────────────────────────────────────
if [ "$RESET" -eq 1 ]; then
  warn "RESET: This will DELETE all database data and uploaded files."
  read -r -p "  Type 'yes' to confirm: " confirm
  if [ "$confirm" != "yes" ]; then
    echo "  Aborted."
    exit 0
  fi
  step "Removing containers and volumes..."
  $COMPOSE down -v
  ok "All containers and volumes removed."
fi

# ── --clean ───────────────────────────────────────────────────────────────────
if [ "$CLEAN" -eq 1 ]; then
  step "Clearing build caches..."

  VITE_CACHE="$ROOT/apps/web/node_modules/.vite"
  if [ -d "$VITE_CACHE" ]; then
    rm -rf "$VITE_CACHE"
    ok "Removed apps/web/node_modules/.vite"
  fi

  find "$ROOT" -name "*.tsbuildinfo" -not -path "*/node_modules/*" -delete 2>/dev/null || true
  ok "Removed .tsbuildinfo files"

  if docker images -q --filter "dangling=true" 2>/dev/null | grep -q .; then
    docker image prune -f >/dev/null
    ok "Pruned dangling Docker images"
  fi

  docker builder prune -f >/dev/null 2>&1 || true
  ok "Pruned Docker build cache"
fi

# ── First-time detection ──────────────────────────────────────────────────────
FIRST_RUN=0
if ! docker volume ls --format "{{.Name}}" 2>/dev/null | grep -q "constellia_postgres_data"; then
  FIRST_RUN=1
  REBUILD=1
  echo ""
  echo "  ┌──────────────────────────────────────────────────────┐"
  echo "  │       First-time Constellia setup detected            │"
  echo "  │  Database will be created and seeded automatically.   │"
  echo "  └──────────────────────────────────────────────────────┘"
fi

# ── Start stack ───────────────────────────────────────────────────────────────
step "Starting Constellia dev stack..."

UP_FLAGS=""
if [ "$REBUILD" -eq 1 ] && [ "$CLEAN" -eq 1 ]; then
  # --renew-anon-volumes recreates node_modules volumes from the fresh image
  UP_FLAGS="--build --renew-anon-volumes"
elif [ "$REBUILD" -eq 1 ]; then
  UP_FLAGS="--build"
fi

echo "  Running: $COMPOSE up -d $UP_FLAGS"
# shellcheck disable=SC2086
$COMPOSE up -d $UP_FLAGS

# ── Health check ──────────────────────────────────────────────────────────────
step "Waiting for server to be ready..."
HEALTH_URL="http://localhost:3000/health"
READY=0
for i in $(seq 1 30); do
  sleep 2
  if curl -sf "$HEALTH_URL" >/dev/null 2>&1; then
    READY=1
    break
  fi
  echo "  ... ($((i * 2)) s)"
done

echo ""
if [ "$READY" -eq 1 ]; then
  echo "  ┌──────────────────────────────────────────────────────┐"
  echo "  │              Constellia is running!                   │"
  echo "  ├──────────────────────────────────────────────────────┤"
  echo "  │  Web client  →  http://localhost:5173                 │"
  echo "  │  API server  →  http://localhost:3000                 │"
  echo "  │  Health      →  http://localhost:3000/health          │"
  if [ "$FIRST_RUN" -eq 1 ]; then
    echo "  ├──────────────────────────────────────────────────────┤"
    echo "  │  Default login:  admin@example.com                     │"
    echo "  │  Password:       dev-password-123                     │"
  fi
  echo "  └──────────────────────────────────────────────────────┘"
else
  warn "Server did not respond within 60 seconds."
  echo "  Check logs with: $COMPOSE logs server"
fi

# ── Tail logs ─────────────────────────────────────────────────────────────────
if [ "$LOGS" -eq 1 ]; then
  step "Tailing logs (Ctrl+C to stop)..."
  $COMPOSE logs -f
fi
