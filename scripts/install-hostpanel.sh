#!/usr/bin/env bash
set -Eeuo pipefail

# Prime Logic HostPanel installer: provisions the application only.
# It deliberately does not install/replace Nginx, PHP, MySQL, SSL, or HostPanel.
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash scripts/install-hostpanel.sh"; exit 1; }
[[ -d /opt/hostpanel ]] || { echo "HostPanel was not detected at /opt/hostpanel. Use the standalone installer instead."; exit 1; }

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="${APP_DIR:-$ROOT_DIR}"
SITE_USER="${SITE_USER:-primelogic}"
WEB_USER="${WEB_USER:-www-data}"
WEB_GROUP="${WEB_GROUP:-www-data}"
PHP_BIN="${PHP_BIN:-/usr/bin/php8.5}"
DOMAIN="${DOMAIN:-primelogic.com.np}"

fail(){ echo "ERROR: $*" >&2; exit 1; }
say(){ printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
id "$SITE_USER" >/dev/null 2>&1 || fail "Site user $SITE_USER does not exist."
id "$WEB_USER" >/dev/null 2>&1 || fail "Web server user $WEB_USER does not exist."
[[ -x "$PHP_BIN" ]] || fail "PHP CLI binary not found: $PHP_BIN"
[[ -f "$APP_DIR/backend/artisan" && -f "$APP_DIR/frontend/package.json" ]] || fail "Run this script from the extracted Prime Logic source directory."
[[ ! -e "$APP_DIR/backend/.env" ]] || fail "Existing backend/.env detected. Refusing to overwrite an existing installation."
[[ "$APP_DIR" == /home/* ]] || fail "APP_DIR must be inside /home."
[[ "$APP_DIR" != *public_html* ]] || fail "APP_DIR must not be inside public_html."
command -v composer >/dev/null 2>&1 || fail "Composer is missing."
command -v npm >/dev/null 2>&1 || fail "npm is missing."
if ! command -v setfacl >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update
  apt-get install -y acl
fi
command -v mysql >/dev/null 2>&1 || fail "MySQL client is missing."
command -v rsync >/dev/null 2>&1 || fail "rsync is missing."
command -v sudo >/dev/null 2>&1 || fail "sudo is missing."
command -v curl >/dev/null 2>&1 || fail "curl is missing."
command -v nginx >/dev/null 2>&1 || fail "Nginx is missing."
[[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ ]] || fail "Invalid domain."

read -r -p "MySQL database name [primelogic]: " DB_NAME; DB_NAME="${DB_NAME:-primelogic}"
read -r -p "MySQL database user [primelogic]: " DB_USER; DB_USER="${DB_USER:-primelogic}"
read -r -s -p "MySQL database password: " DB_PASS; echo
read -r -p "Administrator name [Prime Logic Administrator]: " ADMIN_NAME; ADMIN_NAME="${ADMIN_NAME:-Prime Logic Administrator}"
read -r -p "Administrator email [admin@$DOMAIN]: " ADMIN_EMAIL; ADMIN_EMAIL="${ADMIN_EMAIL:-admin@$DOMAIN}"
read -r -s -p "Administrator password (minimum 14 characters): " ADMIN_PASS; echo
[[ "$DB_NAME" =~ ^[A-Za-z0-9_]+$ && "$DB_USER" =~ ^[A-Za-z0-9_]+$ && -n "$DB_PASS" ]] || fail "Invalid database name/user or empty password."
[[ "$ADMIN_EMAIL" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] || fail "Invalid administrator email."
[[ ${#ADMIN_PASS} -ge 14 ]] || fail "Administrator password must be at least 14 characters."

dotenv_quote(){
  local value="$1"
  value="${value//\\/\\\\}"
  value="${value//\"/\\\"}"
  value="${value//$'\n'/}"
  printf '"%s"' "$value"
}

say "Checking the existing HostPanel website configuration"
if ! grep -RqsE "root[[:space:]]+$APP_DIR/backend/public;" /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null; then
  fail "HostPanel Nginx does not appear to point $DOMAIN to $APP_DIR/backend/public. Configure the site's document root in HostPanel first; this installer will not overwrite the vhost."
fi

say "Preparing application ownership and runtime directories"
chown -R "$SITE_USER":"$SITE_USER" "$APP_DIR"
install -d -o "$SITE_USER" -g "$SITE_USER" -m 0750 "$APP_DIR/backend/storage/app/public" "$APP_DIR/backend/storage/app/updates" "$APP_DIR/backend/storage/framework/cache/data" "$APP_DIR/backend/storage/framework/sessions" "$APP_DIR/backend/storage/framework/views" "$APP_DIR/backend/storage/logs" "$APP_DIR/backend/bootstrap/cache"
install -d -o "$SITE_USER" -g "$WEB_GROUP" -m 0755 "$APP_DIR/backend/public/spa" "$APP_DIR/backend/public/assets"
setfacl -m "u:$WEB_USER:--x" "$(dirname "$APP_DIR")"
setfacl -m "u:$WEB_USER:--x" "$APP_DIR"
setfacl -m "u:$WEB_USER:--x" "$APP_DIR/backend"
setfacl -m "u:$WEB_USER:--x" "$APP_DIR/backend/storage" "$APP_DIR/backend/storage/app"
setfacl -R -m "u:$WEB_USER:r-X" "$APP_DIR/backend/storage/app/public"
setfacl -d -m "u:$WEB_USER:r-X" "$APP_DIR/backend/storage/app/public"

say "Creating production environment"
APP_KEY="base64:$(openssl rand -base64 32)"
cat > "$APP_DIR/backend/.env" <<ENV
APP_NAME="Prime Logic"
APP_ENV=production
APP_KEY=$APP_KEY
APP_DEBUG=false
APP_URL=https://$DOMAIN
APP_TIMEZONE=Asia/Kathmandu
LOG_CHANNEL=stack
LOG_LEVEL=warning
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=$DB_NAME
DB_USERNAME=$DB_USER
DB_PASSWORD=$(dotenv_quote "$DB_PASS")
SESSION_DRIVER=database
SESSION_LIFETIME=120
SESSION_ENCRYPT=true
SESSION_SECURE_COOKIE=true
SESSION_SAME_SITE=lax
CACHE_STORE=database
QUEUE_CONNECTION=database
FILESYSTEM_DISK=local
MAIL_MAILER=log
MAIL_FROM_ADDRESS=info@$DOMAIN
MAIL_FROM_NAME="Prime Logic"
FRONTEND_URL=https://$DOMAIN
INITIAL_ADMIN_NAME=$(dotenv_quote "$ADMIN_NAME")
INITIAL_ADMIN_EMAIL=$ADMIN_EMAIL
INITIAL_ADMIN_PASSWORD=$(dotenv_quote "$ADMIN_PASS")
ENV
chown "$SITE_USER":"$SITE_USER" "$APP_DIR/backend/.env"
chmod 640 "$APP_DIR/backend/.env"
unset DB_PASS ADMIN_PASS

say "Installing Laravel production dependencies"
cd "$APP_DIR/backend"
sudo -u "$SITE_USER" "$PHP_BIN" "$(command -v composer)" install --no-dev --no-interaction --prefer-dist --optimize-autoloader
sudo -u "$SITE_USER" "$PHP_BIN" artisan package:discover
sudo -u "$SITE_USER" "$PHP_BIN" artisan key:generate --force
sudo -u "$SITE_USER" "$PHP_BIN" artisan migrate --force
sudo -u "$SITE_USER" "$PHP_BIN" artisan db:seed --force
sed -i '/^INITIAL_ADMIN_PASSWORD=/d' "$APP_DIR/backend/.env"
sudo -u "$SITE_USER" "$PHP_BIN" artisan storage:link || true

say "Building and publishing the frontend"
printf 'VITE_API_BASE_URL=/api\nVITE_DEMO_MODE=false\nVITE_CONTACT_EMAIL=info@%s\n' "$DOMAIN" > "$APP_DIR/frontend/.env.production"
chown "$SITE_USER":"$SITE_USER" "$APP_DIR/frontend/.env.production"
cd "$APP_DIR/frontend"
sudo -u "$SITE_USER" npm ci --no-audit --no-fund
sudo -u "$SITE_USER" npm run typecheck
sudo -u "$SITE_USER" npm run build
install -d -o "$SITE_USER" -g "$WEB_GROUP" -m 0755 "$APP_DIR/backend/public/spa" "$APP_DIR/backend/public/assets"
install -o "$SITE_USER" -g "$WEB_GROUP" -m 0644 "$APP_DIR/frontend/dist/index.html" "$APP_DIR/backend/public/spa/index.html"
rsync -a --delete "$APP_DIR/frontend/dist/assets/" "$APP_DIR/backend/public/assets/"
rsync -a "$APP_DIR/frontend/dist/" "$APP_DIR/backend/public/" --exclude=index.html --exclude=assets/
chown -R "$SITE_USER":"$WEB_GROUP" "$APP_DIR/backend/public"
find "$APP_DIR/backend/public" -type d -exec chmod 755 {} \;
find "$APP_DIR/backend/public" -type f -exec chmod 644 {} \;
chown -R "$SITE_USER":"$SITE_USER" "$APP_DIR/backend/storage" "$APP_DIR/backend/bootstrap/cache"
chmod -R u+rwX "$APP_DIR/backend/storage" "$APP_DIR/backend/bootstrap/cache"

say "Optimizing Laravel"
cd "$APP_DIR/backend"
sudo -u "$SITE_USER" "$PHP_BIN" artisan optimize:clear
sudo -u "$SITE_USER" "$PHP_BIN" artisan config:cache
sudo -u "$SITE_USER" "$PHP_BIN" artisan route:cache
sudo -u "$SITE_USER" "$PHP_BIN" artisan view:cache

say "Installing the signed update helper"
APP_DIR="$APP_DIR" WEB_USER="$SITE_USER" PHP_BIN="$PHP_BIN" bash "$APP_DIR/scripts/install-updater-helper.sh"

say "Checking the live HostPanel Nginx configuration"
nginx -t
systemctl reload nginx
curl -fsS "https://$DOMAIN/up" >/dev/null
curl -fsS "https://$DOMAIN/api/health"
echo
echo "Installation completed. Admin URL: https://$DOMAIN/login"
echo "The HostPanel Nginx document root and SSL certificate were not modified."
