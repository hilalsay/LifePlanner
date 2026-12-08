#!/usr/bin/env bash
# Rotate the LifePlanner Postgres password and restart the backend.
# Run from anywhere:  bash ~/LifePlanner/backend/rotate-db-password.sh
# The new password is written only to backend/.env and never printed.
set -euo pipefail
cd "$(dirname "$0")"

cp -p .env .env.bak-before-dbpass
chmod 600 .env .env.bak-before-dbpass

OLD_URL=$(grep '^DATABASE_URL=' .env | cut -d= -f2-)
NEW_PW=$(openssl rand -hex 24)
NEW_URL=$(python3 -c 'import sys,re; print(re.sub(r"(//[^:]+:)[^@]*@", lambda m: m.group(1)+sys.argv[2]+"@", sys.argv[1]))' "$OLD_URL" "$NEW_PW")

# 1. Change the password (a Postgres role may change its own password; no sudo needed)
psql "$OLD_URL" -q -c "ALTER USER lifeplanner PASSWORD '$NEW_PW';"

# 2. Point the app at it
python3 - "$NEW_URL" <<'EOF'
import sys
lines = open(".env").read().splitlines(True)
lines = [("DATABASE_URL=" + sys.argv[1] + "\n") if l.startswith("DATABASE_URL=") else l for l in lines]
open(".env", "w").writelines(lines)
EOF

psql "$NEW_URL" -Atc "select 'new password works'"
psql "$OLD_URL" -Atc "select 1" >/dev/null 2>&1 && echo "WARNING: old password still accepted" || echo "old password rejected"
env -u DATABASE_URL venv/bin/alembic current 2>&1 | tail -1

# 3. Restart so the backend uses the new password (asks for your sudo password)
sudo systemctl restart lifeplanner-backend
sleep 3
systemctl is-active lifeplanner-backend
curl -s -o /dev/null -w "API status: %{http_code} (401 = up, not logged in)\n" https://lifeplanner.hilalsay.com.tr/api/v1/auth/me
echo "Done. Backup of the previous .env: backend/.env.bak-before-dbpass (delete once happy)."
