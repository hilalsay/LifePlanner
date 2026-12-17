#!/usr/bin/env bash
#
# Production redeploy for the VPS. Run this ON the server (it pulls main,
# updates deps, rebuilds the frontend, and restarts the backend via systemd).
#
#   ssh hilal@<vps> 'cd ~/LifePlanner && ./deploy.sh'
#
# Architecture (see deploy/systemd/ for the unit files):
#   - lifeplanner-backend.service  : uvicorn :8000 (runs migrations on start)
#   - lifeplanner-frontend.service : oneshot `npm run build` -> frontend/dist/
#   - nginx                        : serves frontend/dist/, proxies /api -> :8000
#
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$PROJECT_DIR/backend"
FRONTEND_DIR="$PROJECT_DIR/frontend"

GREEN='\033[0;32m'; CYAN='\033[0;36m'; NC='\033[0m'
log()  { echo -e "${GREEN}[✓]${NC} $*"; }
info() { echo -e "${CYAN}[→]${NC} $*"; }

cd "$PROJECT_DIR"

# 0. Copy of the database first; no copy, no deploy. Copies older than 30 days go
#    (the privacy notice says so: frontend/src/lib/legal).
info "Backing up the database..."
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups}"
BACKUP="$BACKUP_DIR/lifeplanner-db-$(date +%Y%m%d-%H%M%S).dump"
mkdir -p "$BACKUP_DIR"
# The password goes through the environment, not the command line, where other users could read it.
read -r PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE < <(cd "$BACKEND_DIR" && venv/bin/python -c '
from sqlalchemy import make_url
from app.config import settings
u = make_url(settings.database_url)
print(u.host or "localhost", u.port or 5432, u.username, u.password, u.database)')
export PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE
( umask 077; pg_dump -Fc -f "$BACKUP" )
unset PGPASSWORD
BACKUP_CONTENT="$(pg_restore -l "$BACKUP")"
[[ "$BACKUP_CONTENT" == *"TABLE DATA public users"* ]] || { echo "The backup is empty, stopping." >&2; exit 1; }
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'lifeplanner-db-*' -mtime +30 -delete
log "Database saved to $BACKUP."

# 1. Pull latest main (fast-forward only; aborts on local divergence)
info "Pulling latest main..."
git pull --ff-only origin main
log "Source updated to $(git rev-parse --short HEAD)."

# 2. Backend dependencies (no-op if unchanged)
info "Syncing backend dependencies..."
# The venv may be created by `uv venv`, which ships without pip.
if [[ -x "$BACKEND_DIR/venv/bin/pip" ]]; then
  "$BACKEND_DIR/venv/bin/pip" install -q -r "$BACKEND_DIR/requirements.txt"
else
  uv pip install -q --python "$BACKEND_DIR/venv/bin/python" -r "$BACKEND_DIR/requirements.txt"
fi

# 3. Frontend dependencies (no-op if unchanged)
info "Syncing frontend dependencies..."
npm --prefix "$FRONTEND_DIR" install --no-audit --no-fund

# 4. Rebuild the frontend bundle (oneshot service cleans caches + builds dist/)
# Use restart, not start: a RemainAfterExit oneshot stays "active" after its
# first run, so `start` would be a no-op and skip the rebuild.
info "Rebuilding frontend..."
sudo systemctl restart lifeplanner-frontend.service
log "Frontend rebuilt -> $FRONTEND_DIR/dist"

# 5. Restart the backend (runs alembic migrations on start)
info "Restarting backend..."
sudo systemctl restart lifeplanner-backend.service

# 6. Report
sleep 2
info "Backend status:"
systemctl --no-pager --lines=0 status lifeplanner-backend.service | head -4
SERVED_JS="$(curl -s https://lifeplanner.hilalsay.com.tr/ | grep -oE 'assets/index-[^\"]*\.js' | head -1 || true)"
log "Deploy complete. Served bundle: ${SERVED_JS:-unknown}"
