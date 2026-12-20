#!/usr/bin/env bash
set -Eeuo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="${APP_DIR:-/home/primelogic/app}"
WEB_USER="${WEB_USER:-}"
PHP_BIN="${PHP_BIN:-$(command -v php)}"
[[ $EUID -eq 0 ]] || { echo "Run with sudo: APP_DIR=/home/primelogic/app WEB_USER=primelogic bash scripts/install-updater-helper.sh"; exit 1; }
[[ -f "$APP_DIR/backend/artisan" && -f "$APP_DIR/backend/config/update-public.pem" ]] || { echo "Prime Logic installation not found at $APP_DIR"; exit 1; }
if [[ -z "$WEB_USER" ]]; then WEB_USER="$(stat -c '%U' "$APP_DIR/backend/storage")"; fi
id "$WEB_USER" >/dev/null 2>&1 || { echo "Invalid web user: $WEB_USER"; exit 1; }
[[ -x "$PHP_BIN" ]] || { echo "Invalid PHP CLI binary: $PHP_BIN"; exit 1; }
install -d -o root -g root -m 0755 /etc/primelogic-updater
install -o root -g root -m 0644 "$APP_DIR/backend/config/update-public.pem" /etc/primelogic-updater/public.pem
cat > /etc/primelogic-updater/config <<CONF
APP_DIR='$APP_DIR'
WEB_USER='$WEB_USER'
PHP_BIN='$PHP_BIN'
REPOSITORY='therealkiranda/primelogic'
PUBLIC_KEY='/etc/primelogic-updater/public.pem'
CONF
chmod 600 /etc/primelogic-updater/config
install -o root -g root -m 0755 "$ROOT_DIR/scripts/primelogic-update.sh" /usr/local/sbin/primelogic-update
printf '%s ALL=(root) NOPASSWD: /usr/local/sbin/primelogic-update\n' "$WEB_USER" > /etc/sudoers.d/primelogic-updater
chmod 440 /etc/sudoers.d/primelogic-updater
visudo -cf /etc/sudoers.d/primelogic-updater
echo "Secure updater installed. Web user: $WEB_USER; app: $APP_DIR"
