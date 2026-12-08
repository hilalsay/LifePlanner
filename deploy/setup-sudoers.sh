#!/usr/bin/env bash
# One-time setup: let user "hilal" restart the two LifePlanner services
# without a password, so ./deploy.sh can run non-interactively.
# Run in a real terminal:   sudo bash ~/LifePlanner/deploy/setup-sudoers.sh
set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "Run with sudo: sudo bash $0" >&2
  exit 1
fi

TARGET=/etc/sudoers.d/lifeplanner-deploy
TMP=$(mktemp)
cat > "$TMP" <<'EOF'
hilal ALL=(root) NOPASSWD: /usr/bin/systemctl restart lifeplanner-frontend.service, /usr/bin/systemctl restart lifeplanner-backend.service
EOF

# Validate before installing so a typo can never lock out sudo.
visudo -cf "$TMP"
install -m 440 -o root -g root "$TMP" "$TARGET"
rm -f "$TMP"
visudo -c
echo "Installed $TARGET"
