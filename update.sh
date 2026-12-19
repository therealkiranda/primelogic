#!/usr/bin/env bash
set -Eeuo pipefail
APP_DIR="${APP_DIR:-/home/primelogic/app}"
BACKEND="$APP_DIR/backend"
FRONTEND="$APP_DIR/frontend"
REQUESTED="${1:-latest}"
REPO_URL="${REPO_URL:-https://github.com/therealkiranda/primelogic.git}"
LOG_FILE="/var/log/primelogic-update.log"
exec > >(tee -a "$LOG_FILE") 2>&1
[[ ${EUID:-$(id -u)} -eq 0 ]] || { echo 'Run with sudo: sudo bash update.sh [tag|latest]'; exit 1; }
[[ -d "$APP_DIR/.git" && -f "$BACKEND/.env" ]] || { echo 'Git checkout or backend/.env not found. Run install.sh first.'; exit 1; }
cd "$APP_DIR"
git remote get-url origin >/dev/null 2>&1 || git remote add origin "$REPO_URL"
git fetch --prune --tags origin
[[ -z "$(git status --porcelain --untracked-files=normal)" ]] || { echo 'Working tree contains local changes. Commit or clean them before updating.'; exit 1; }
PREVIOUS="$(git rev-parse HEAD)"
if [[ "$REQUESTED" == latest ]]; then
  git show-ref --verify --quiet refs/remotes/origin/main || { echo 'origin/main is missing. Push the initial release first.'; exit 1; }
  TARGET="$(git rev-parse origin/main)"
else
  TARGET="$(git rev-parse --verify "$REQUESTED^{commit}")"
fi
echo "Prime Logic update: $(git describe --tags --always) -> $REQUESTED"
DB_NAME="$(php -r '$e=parse_ini_file($argv[1]); echo $e["DB_DATABASE"]??"";' "$BACKEND/.env")"
DB_USER="$(php -r '$e=parse_ini_file($argv[1]); echo $e["DB_USERNAME"]??"";' "$BACKEND/.env")"
DB_PASS="$(php -r '$e=parse_ini_file($argv[1]); echo $e["DB_PASSWORD"]??"";' "$BACKEND/.env")"
[[ -n "$DB_NAME" && -n "$DB_USER" ]] || { echo 'Cannot read database credentials; aborting.'; exit 1; }
STATE_DIR=/var/backups/primelogic
install -d -m 700 "$STATE_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
MYSQL_PWD="$DB_PASS" mysqldump --single-transaction --routines --triggers -u "$DB_USER" "$DB_NAME" | gzip > "$STATE_DIR/${DB_NAME}-${STAMP}.sql.gz"

php artisan down --retry=60 || true
ROLLBACK=0
if [[ "$REQUESTED" == latest ]]; then
  git checkout -B main "$TARGET"
else
  git checkout --detach "$TARGET"
fi
cd "$BACKEND"
composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader || ROLLBACK=1
if [[ $ROLLBACK -eq 0 ]]; then
  cd "$FRONTEND"
  printf 'VITE_API_BASE_URL=/api\nVITE_DEMO_MODE=false\nVITE_CONTACT_EMAIL=info@primelogic.com.np\n' > .env.production
  npm install --no-audit --no-fund && npm run typecheck && npm run build || ROLLBACK=1
fi
if [[ $ROLLBACK -eq 0 ]]; then
  install -d -o www-data -g www-data "$BACKEND/public/spa" "$BACKEND/public/assets"
  install -o www-data -g www-data -m 0644 "$FRONTEND/dist/index.html" "$BACKEND/public/spa/index.html"
  rsync -a --delete "$FRONTEND/dist/assets/" "$BACKEND/public/assets/"
  rsync -a "$FRONTEND/dist/" "$BACKEND/public/" --exclude='index.html' --exclude='assets/'
  cd "$BACKEND"
  php artisan migrate --force || ROLLBACK=1
fi
if [[ $ROLLBACK -eq 1 ]]; then
  cd "$APP_DIR"
  git checkout --detach "$PREVIOUS"
  cd "$BACKEND"
  composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader || true
  php artisan optimize:clear || true
  php artisan up || true
  echo 'Update failed. Previous code restored. Database backup retained; inspect migrations before retrying.'
  exit 1
fi
cd "$BACKEND"
php artisan optimize:clear
php artisan config:cache
php artisan route:cache
php artisan view:cache
php artisan up
systemctl restart primelogic-queue.service 2>/dev/null || true
nginx -t && systemctl reload nginx
echo "Updated successfully to $(git describe --tags --always)."
echo "Database backup: $STATE_DIR/${DB_NAME}-${STAMP}.sql.gz"
echo 'Database rollback is not automatic; restore the backup manually only if a migration changed data incompatibly.'
