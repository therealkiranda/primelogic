#!/usr/bin/env bash
set -Eeuo pipefail
DOMAIN="primelogic.com.np"
REPO_URL="https://github.com/therealkiranda/primelogic.git"
RELEASE_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(cat "$RELEASE_ROOT/VERSION")"
APP_DIR="${APP_DIR:-/home/primelogic/app}"
LOG_FILE="/var/log/primelogic-install.log"
exec > >(tee -a "$LOG_FILE") 2>&1
say(){ printf '\n[Prime Logic] %s\n' "$*"; }
fail(){ echo "ERROR: $*" >&2; exit 1; }
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail 'VERSION file is missing or invalid.'
[[ ${EUID:-$(id -u)} -eq 0 ]] || fail 'Run: sudo bash install.sh'
[[ ! -d /opt/hostpanel ]] || fail 'HostPanel detected. Do not run this standalone installer; follow HOSTPANEL-INSTALL.md to preserve HostPanel-managed Nginx configuration.'
[[ -f "$RELEASE_ROOT/backend/artisan" && -f "$RELEASE_ROOT/frontend/package.json" ]] || fail 'Extract the complete release ZIP before running this script.'
. /etc/os-release
[[ "$ID" == ubuntu && "${VERSION_ID%%.*}" -ge 22 ]] || fail 'Ubuntu 22.04 or newer is required.'
[[ "$APP_DIR" == /home/* && "$APP_DIR" != /home/*/public_html* ]] || fail 'APP_DIR must be a private path under /home, not public_html.'
[[ ! -e "$APP_DIR/backend/.env" ]] || fail "An installation already exists at $APP_DIR. Use update.sh instead."
if [[ -d "$APP_DIR" && -n "$(find "$APP_DIR" -mindepth 1 -maxdepth 1 -print -quit)" ]]; then
  fail "APP_DIR $APP_DIR is not empty. Choose an empty APP_DIR or inspect/remove its contents manually."
fi

read -r -p 'MySQL database name [primelogic]: ' DB_NAME; DB_NAME=${DB_NAME:-primelogic}
read -r -p 'MySQL database username [primelogic]: ' DB_USER; DB_USER=${DB_USER:-primelogic}
read -r -s -p 'MySQL database password (blank = generate): ' DB_PASS; echo
DB_PASS=${DB_PASS:-$(openssl rand -hex 24)}
[[ "$DB_NAME" =~ ^[A-Za-z0-9_]+$ && "$DB_USER" =~ ^[A-Za-z0-9_]+$ && "$DB_PASS" =~ ^[A-Za-z0-9_-]{16,128}$ ]] || fail 'Database names/users must be alphanumeric with underscores; password must be 16–128 letters, digits, _ or -.'
read -r -p 'Initial admin full name [Prime Logic Administrator]: ' ADMIN_NAME; ADMIN_NAME=${ADMIN_NAME:-Prime Logic Administrator}
read -r -p 'Initial admin email [info@primelogic.com.np]: ' ADMIN_EMAIL; ADMIN_EMAIL=${ADMIN_EMAIL:-info@primelogic.com.np}
read -r -s -p 'Initial admin password (minimum 14 characters): ' ADMIN_PASS; echo
[[ ${#ADMIN_PASS} -ge 14 ]] || fail 'Admin password must contain at least 14 characters.'

say 'Installing required packages'
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y ca-certificates curl git unzip rsync nginx software-properties-common gnupg2 openssl mysql-server
add-apt-repository -y ppa:ondrej/php
apt-get update
apt-get install -y php8.3 php8.3-cli php8.3-fpm php8.3-mysql php8.3-xml php8.3-curl php8.3-mbstring php8.3-zip php8.3-bcmath php8.3-intl php8.3-gd
if ! command -v composer >/dev/null 2>&1; then
  EXPECTED="$(curl -fsSL https://composer.github.io/installer.sig)"
  curl -fsSL https://getcomposer.org/installer -o /tmp/composer-setup.php
  ACTUAL="$(php -r "echo hash_file('sha384','/tmp/composer-setup.php');")"
  [[ "$EXPECTED" == "$ACTUAL" ]] || fail 'Composer installer signature mismatch.'
  php /tmp/composer-setup.php --install-dir=/usr/local/bin --filename=composer
  rm -f /tmp/composer-setup.php
fi
if ! command -v node >/dev/null 2>&1 || [[ "$(node -p 'Number(process.versions.node.split(".")[0])')" -lt 20 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

say 'Copying application into private directory'
install -d -m 0750 "$APP_DIR"
rsync -a --delete --exclude='.git/' --exclude='backend/.env' --exclude='backend/vendor/' --exclude='backend/storage/' "$RELEASE_ROOT/" "$APP_DIR/"
install -d -o www-data -g www-data -m 0770 "$APP_DIR/backend/storage/app/private" "$APP_DIR/backend/storage/framework/cache/data" "$APP_DIR/backend/storage/framework/sessions" "$APP_DIR/backend/storage/framework/views" "$APP_DIR/backend/storage/logs" "$APP_DIR/backend/bootstrap/cache"
install -d -o www-data -g www-data -m 0755 "$APP_DIR/backend/public/assets" "$APP_DIR/backend/public/spa"

say 'Creating database and restricted database user'
mysql <<SQL
CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASS';
ALTER USER '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASS';
CREATE USER IF NOT EXISTS '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
ALTER USER '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'localhost';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL

say 'Generating the Ed25519 license signing key pair'
mapfile -t LICENSE_KEYS < <(php -r '$pair=sodium_crypto_sign_keypair(); echo base64_encode(sodium_crypto_sign_secretkey($pair)), PHP_EOL, base64_encode(sodium_crypto_sign_publickey($pair)), PHP_EOL;')
[[ ${#LICENSE_KEYS[@]} -eq 2 && ${#LICENSE_KEYS[0]} -gt 0 && ${#LICENSE_KEYS[1]} -gt 0 ]] || fail 'Unable to generate license signing keys.'
LICENSE_SIGNING_SECRET="${LICENSE_KEYS[0]}"
LICENSE_PUBLIC_KEY="${LICENSE_KEYS[1]}"

say 'Writing Laravel production environment'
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
DB_PASSWORD="$DB_PASS"
SESSION_DRIVER=database
SESSION_LIFETIME=120
SESSION_ENCRYPT=true
SESSION_SECURE_COOKIE=true
SESSION_SAME_SITE=lax
CACHE_STORE=database
QUEUE_CONNECTION=database
FILESYSTEM_DISK=local
MAIL_MAILER=log
FRONTEND_URL=https://$DOMAIN
INITIAL_ADMIN_NAME="$ADMIN_NAME"
INITIAL_ADMIN_EMAIL=$ADMIN_EMAIL
INITIAL_ADMIN_PASSWORD="$ADMIN_PASS"
LICENSE_SIGNING_SECRET=$LICENSE_SIGNING_SECRET
LICENSE_PUBLIC_KEY=$LICENSE_PUBLIC_KEY
ENV
chmod 640 "$APP_DIR/backend/.env"

say 'Installing Laravel dependencies and database schema'
cd "$APP_DIR/backend"
composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader
php artisan migrate --force
php artisan db:seed --force
php artisan storage:link || true
sed -i '/^INITIAL_ADMIN_PASSWORD=/d' .env
unset ADMIN_PASS

say 'Building frontend and placing it beside Laravel public front controller'
cd "$APP_DIR/frontend"
printf 'VITE_API_BASE_URL=/api\nVITE_DEMO_MODE=false\nVITE_CONTACT_EMAIL=info@primelogic.com.np\n' > .env.production
npm install --no-audit --no-fund
npm run typecheck
npm run build
install -d -o www-data -g www-data -m 0755 "$APP_DIR/backend/public/spa" "$APP_DIR/backend/public/assets"
install -o www-data -g www-data -m 0644 dist/index.html "$APP_DIR/backend/public/spa/index.html"
rsync -a --delete dist/assets/ "$APP_DIR/backend/public/assets/"
rsync -a dist/ "$APP_DIR/backend/public/" --exclude='index.html' --exclude='assets/'

say 'Configuring the single-domain Nginx site'
SSL_CERT="/etc/letsencrypt/live/$DOMAIN/fullchain.pem"
SSL_KEY="/etc/letsencrypt/live/$DOMAIN/privkey.pem"
EXISTING_VHOST="$(grep -RIlE "server_name[^;]*${DOMAIN//./\.}" /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null | head -n1 || true)"
if [[ -n "$EXISTING_VHOST" ]]; then
  VHOST="$EXISTING_VHOST"
else
  VHOST="/etc/nginx/sites-available/$DOMAIN"
fi
EXISTING_CERT=""
EXISTING_KEY=""
if [[ -f "$VHOST" ]]; then
  EXISTING_CERT="$(awk '$1=="ssl_certificate" {gsub(/;/,"",$2); print $2; exit}' "$VHOST" || true)"
  EXISTING_KEY="$(awk '$1=="ssl_certificate_key" {gsub(/;/,"",$2); print $2; exit}' "$VHOST" || true)"
fi
[[ -f "$EXISTING_CERT" ]] && SSL_CERT="$EXISTING_CERT"
[[ -f "$EXISTING_KEY" ]] && SSL_KEY="$EXISTING_KEY"
PHP_SOCKET="/run/php/php8.3-fpm.sock"
[[ -S "$PHP_SOCKET" ]] || fail "PHP-FPM socket not found: $PHP_SOCKET"
write_server(){
  local listen_line="$1" ssl_directives="$2"
  cat <<NGINX
server {
    listen $listen_line;
    $ssl_directives
    server_name $DOMAIN www.$DOMAIN;
    root $APP_DIR/backend/public;
    index index.php;
    client_max_body_size 25m;
    location ^~ /.well-known/acme-challenge/ { allow all; }
    location ~ /\\. { deny all; }
    location ~* /(\\.env|composer\\.(json|lock)|package(-lock)?\\.json|artisan|vendor/|storage/) { deny all; }
    location ^~ /assets/ { expires 30d; add_header Cache-Control "public, immutable"; try_files \$uri =404; }
    location = /favicon.svg { try_files \$uri =404; }
    location / { try_files \$uri /index.php?\$query_string; }
    location ~ \\.php$ { include snippets/fastcgi-php.conf; fastcgi_pass unix:$PHP_SOCKET; fastcgi_param SCRIPT_FILENAME \$realpath_root\$fastcgi_script_name; }
}
NGINX
}
{
  write_server '80' ''
  if [[ -f "$SSL_CERT" && -f "$SSL_KEY" ]]; then
    write_server '443 ssl http2' "ssl_certificate $SSL_CERT; ssl_certificate_key $SSL_KEY; ssl_protocols TLSv1.2 TLSv1.3;"
  fi
} > "$VHOST"
if [[ "$VHOST" == /etc/nginx/sites-available/* ]]; then ln -sfn "$VHOST" "/etc/nginx/sites-enabled/$DOMAIN"; fi

say 'Applying permissions and enabling scheduler/queue'
chown -R root:www-data "$APP_DIR"
find "$APP_DIR" -type d -exec chmod 750 {} \;
find "$APP_DIR" -type f -exec chmod 640 {} \;
chmod 640 "$APP_DIR/backend/.env"
chown -R www-data:www-data "$APP_DIR/backend/storage" "$APP_DIR/backend/bootstrap/cache" "$APP_DIR/backend/public/assets" "$APP_DIR/backend/public/spa"
systemctl enable --now php8.3-fpm
nginx -t
systemctl reload nginx
cd "$APP_DIR/backend"
php artisan optimize:clear
php artisan config:cache
php artisan route:cache
php artisan view:cache
cat > /etc/cron.d/primelogic-scheduler <<CRON
* * * * * www-data cd $APP_DIR/backend && php artisan schedule:run >> /dev/null 2>&1
CRON
chmod 644 /etc/cron.d/primelogic-scheduler
cat > /etc/systemd/system/primelogic-queue.service <<SERVICE
[Unit]
Description=Prime Logic Laravel Queue Worker
After=network.target mysql.service
[Service]
User=www-data
Group=www-data
WorkingDirectory=$APP_DIR/backend
ExecStart=/usr/bin/php artisan queue:work --sleep=3 --tries=3 --timeout=90
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
SERVICE
systemctl daemon-reload
systemctl enable --now primelogic-queue

if [[ ! -d "$APP_DIR/.git" ]]; then
  cd "$APP_DIR"
  git init -b main
  git config user.name 'Prime Logic Release'
  git config user.email 'info@primelogic.com.np'
  git remote add origin "$REPO_URL"
  git add -A
  git commit -m "Prime Logic v$VERSION"
  git tag -a "v$VERSION" -m "Prime Logic v$VERSION"
fi
say 'Installing the root-owned signed update runner'
APP_DIR="$APP_DIR" WEB_USER=www-data bash "$APP_DIR/scripts/install-updater-helper.sh"

say 'Installation finished. Verify /, /admin, /api/health and /up.'
printf 'Website: https://%s/\nAdmin: https://%s/admin\nAPI health: https://%s/api/health\nPrivate app: %s\nInstall log: %s\n' "$DOMAIN" "$DOMAIN" "$DOMAIN" "$APP_DIR" "$LOG_FILE"
echo 'The initial Git commit and v1.0.0 tag are local only. Push them to GitHub after final acceptance.'
