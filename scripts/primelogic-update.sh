#!/usr/bin/env bash
set -Eeuo pipefail
source /etc/primelogic-updater/config
PHP_BIN="${PHP_BIN:-$(command -v php)}"
LOG_DIR="$APP_DIR/backend/storage/logs"
STATUS_DIR="$APP_DIR/backend/storage/app/updates"
mkdir -p "$LOG_DIR" "$STATUS_DIR"
LOG="$LOG_DIR/system-updates.log"
STATUS="$STATUS_DIR/status.json"
CODE_BACKUP=""
UPDATE_APPLIED=0
exec >>"$LOG" 2>&1
exec 9>/run/lock/primelogic-update.lock
flock -n 9 || exit 0
write_status(){ "$PHP_BIN" -r '$p=$argv[1];$s=json_decode($argv[2],true);@mkdir(dirname($p),0775,true);file_put_contents($p,json_encode($s,JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES));' "$STATUS" "$1"; chown "$WEB_USER":"$(id -gn "$WEB_USER")" "$STATUS"; chmod 640 "$STATUS"; }
fail(){ write_status "$("$PHP_BIN" -r 'echo json_encode(["state"=>"failed","message"=>$argv[1],"finished_at"=>date(DATE_ATOM)]);' "$1")"; echo "FAILED: $1"; exit 1; }
trap 'rc=$?; if [[ $rc -ne 0 ]]; then if [[ "$UPDATE_APPLIED" -eq 1 && -n "$CODE_BACKUP" && -f "$CODE_BACKUP" ]]; then tar -xzf "$CODE_BACKUP" -C "$APP_DIR" || true; chown -R "$WEB_USER":"$(id -gn "$WEB_USER")" "$APP_DIR/backend/storage" "$APP_DIR/backend/bootstrap/cache" || true; fi; sudo -u "$WEB_USER" "$PHP_BIN" artisan up >/dev/null 2>&1 || true; write_status "{\"state\":\"failed\",\"message\":\"Updater exited unexpectedly. Check system-updates.log.\",\"finished_at\":\"$(date -Is)\"}"; fi' EXIT
command -v curl >/dev/null && command -v unzip >/dev/null && command -v rsync >/dev/null && [[ -x "$PHP_BIN" ]] || fail "Required updater tools are missing."
API="https://api.github.com/repos/$REPOSITORY/releases/latest"
TMP="$(mktemp -d)"
BACKUP_ROOT="/var/backups/primelogic"
mkdir -p "$BACKUP_ROOT"
chmod 700 "$BACKUP_ROOT"
curl -fsSL --retry 3 "$API" -o "$TMP/release.json" || fail "Could not reach GitHub releases API."
asset_url(){ "$PHP_BIN" -r '$j=json_decode(file_get_contents($argv[1]),true);foreach(($j["assets"]??[]) as $a)if($a["name"]===$argv[2]){echo $a["browser_download_url"];exit(0);}exit(1);' "$TMP/release.json" "$1"; }
for name in manifest.json manifest.sig; do url="$(asset_url "$name")" || fail "Release missing $name"; curl -fsSL "$url" -o "$TMP/$name" || fail "Could not download $name"; done
openssl pkeyutl -verify -pubin -inkey "$PUBLIC_KEY" -rawin -in "$TMP/manifest.json" -sigfile <(base64 -d "$TMP/manifest.sig") >/dev/null 2>&1 || fail "Ed25519 release signature verification failed."
SCHEMA="$("$PHP_BIN" -r '$m=json_decode(file_get_contents($argv[1]),true);echo $m["schema"]??"";' "$TMP/manifest.json")"
PRODUCT="$("$PHP_BIN" -r '$m=json_decode(file_get_contents($argv[1]),true);echo $m["product"]??"";' "$TMP/manifest.json")"
ALGORITHM="$("$PHP_BIN" -r '$m=json_decode(file_get_contents($argv[1]),true);echo $m["algorithm"]??"";' "$TMP/manifest.json")"
RELEASE_TAG="$("$PHP_BIN" -r '$m=json_decode(file_get_contents($argv[1]),true);echo $m["tag_name"]??"";' "$TMP/release.json")"
VERSION="$("$PHP_BIN" -r '$m=json_decode(file_get_contents($argv[1]),true);echo $m["version"]??"";' "$TMP/manifest.json")"
TAG="$("$PHP_BIN" -r '$m=json_decode(file_get_contents($argv[1]),true);echo $m["tag"]??"";' "$TMP/manifest.json")"
PACKAGE="$("$PHP_BIN" -r '$m=json_decode(file_get_contents($argv[1]),true);echo $m["package"]??"";' "$TMP/manifest.json")"
HASH="$("$PHP_BIN" -r '$m=json_decode(file_get_contents($argv[1]),true);echo $m["sha256"]??"";' "$TMP/manifest.json")"
[[ "$SCHEMA" == "1" && "$PRODUCT" == "primelogic" && "$ALGORITHM" == "Ed25519" && "$RELEASE_TAG" == "$TAG" && "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.-][A-Za-z0-9.-]+)?$ && "$TAG" == "v$VERSION" && "$PACKAGE" == "primelogic-update.zip" && "$HASH" =~ ^[a-f0-9]{64}$ ]] || fail "Signed manifest schema or release identity is invalid."
CURRENT="$(cat "$APP_DIR/VERSION" 2>/dev/null || echo 1.0.0)"
if [[ "$(printf '%s
' "$CURRENT" "$VERSION" | sort -V | tail -n1)" != "$VERSION" || "$CURRENT" == "$VERSION" ]]; then fail "Release $VERSION is not newer than installed $CURRENT."; fi
write_status "$("$PHP_BIN" -r 'echo json_encode(["state"=>"downloading","current_version"=>$argv[1],"target_version"=>$argv[2],"started_at"=>date(DATE_ATOM)]);' "$CURRENT" "$VERSION")"
PACKAGE_URL="$(asset_url "$PACKAGE")" || fail "Release package missing."
curl -fL --retry 3 "$PACKAGE_URL" -o "$TMP/$PACKAGE" || fail "Package download failed."
ACTUAL="$(sha256sum "$TMP/$PACKAGE" | awk '{print $1}')"
[[ "$ACTUAL" == "$HASH" ]] || fail "Package SHA-256 mismatch."
mkdir "$TMP/extract"
unzip -q "$TMP/$PACKAGE" -d "$TMP/extract" || fail "Package archive is invalid."
[[ -f "$TMP/extract/backend/artisan" && -f "$TMP/extract/VERSION" ]] || fail "Package does not contain a valid Prime Logic application."
STAMP="$(date +%Y%m%d-%H%M%S)"
CODE_BACKUP="$BACKUP_ROOT/code-$STAMP.tar.gz"
tar -czf "$CODE_BACKUP" --exclude='backend/.env' --exclude='backend/storage' --exclude='.git' -C "$APP_DIR" . || fail "Code backup failed."
chown root:root "$CODE_BACKUP"; chmod 600 "$CODE_BACKUP"
# Keep database credentials and uploaded/customer data outside the release package.
if command -v mysqldump >/dev/null; then
  DBJSON="$("$PHP_BIN" -r 'require $argv[1]."/vendor/autoload.php";$e=Dotenv\Dotenv::createImmutable($argv[1])->safeLoad();echo json_encode([$e["DB_DATABASE"]??"", $e["DB_USERNAME"]??"", $e["DB_PASSWORD"]??"", $e["DB_HOST"]??"127.0.0.1", $e["DB_PORT"]??"3306"]);' "$APP_DIR/backend")"
  DB_NAME="$("$PHP_BIN" -r '$x=json_decode($argv[1],true);echo $x[0]??"";' "$DBJSON")"
  DB_USER="$("$PHP_BIN" -r '$x=json_decode($argv[1],true);echo $x[1]??"";' "$DBJSON")"
  DB_PASS="$("$PHP_BIN" -r '$x=json_decode($argv[1],true);echo $x[2]??"";' "$DBJSON")"
  DB_HOST="$("$PHP_BIN" -r '$x=json_decode($argv[1],true);echo $x[3]??"127.0.0.1";' "$DBJSON")"
  DB_PORT="$("$PHP_BIN" -r '$x=json_decode($argv[1],true);echo $x[4]??"3306";' "$DBJSON")"
  [[ -n "$DB_NAME" && -n "$DB_USER" ]] || fail "Could not read database credentials from backend/.env; refusing update without a database backup."
  MYSQL_PWD="$DB_PASS" mysqldump --single-transaction --routines --triggers -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" "$DB_NAME" | gzip > "$BACKUP_ROOT/db-$STAMP.sql.gz" || fail "Database backup failed."
  chmod 600 "$BACKUP_ROOT/db-$STAMP.sql.gz"
fi
sudo -u "$WEB_USER" "$PHP_BIN" artisan down --retry=60 || true
UPDATE_APPLIED=1
write_status "$("$PHP_BIN" -r 'echo json_encode(["state"=>"installing","current_version"=>$argv[1],"target_version"=>$argv[2],"started_at"=>date(DATE_ATOM)]);' "$CURRENT" "$VERSION")"
rsync -a --exclude='.env' --exclude='storage/' --exclude='.git/' --exclude='node_modules/' "$TMP/extract/" "$APP_DIR/" || fail "Could not copy verified update files."
chown -R "$WEB_USER":"$(id -gn "$WEB_USER")" "$APP_DIR/backend/storage" "$APP_DIR/backend/bootstrap/cache"
cd "$APP_DIR/backend"
if ! sudo -u "$WEB_USER" "$PHP_BIN" artisan migrate --force; then
  tar -xzf "$CODE_BACKUP" -C "$APP_DIR" || true
  UPDATE_APPLIED=0
  chown -R "$WEB_USER":"$(id -gn "$WEB_USER")" "$APP_DIR/backend/storage" "$APP_DIR/backend/bootstrap/cache" || true
  sudo -u "$WEB_USER" "$PHP_BIN" artisan optimize:clear || true
  sudo -u "$WEB_USER" "$PHP_BIN" artisan up || true
  fail "Database migrations failed. Previous code restored; database backup retained at $BACKUP_ROOT/db-$STAMP.sql.gz."
fi
sudo -u "$WEB_USER" "$PHP_BIN" artisan optimize:clear
sudo -u "$WEB_USER" "$PHP_BIN" artisan config:cache
sudo -u "$WEB_USER" "$PHP_BIN" artisan route:cache
sudo -u "$WEB_USER" "$PHP_BIN" artisan view:cache
sudo -u "$WEB_USER" "$PHP_BIN" artisan up || true
systemctl restart primelogic-queue.service 2>/dev/null || true
cp "$APP_DIR/VERSION" "$BACKUP_ROOT/version-$STAMP.txt" 2>/dev/null || true
write_status "$("$PHP_BIN" -r 'echo json_encode(["state"=>"completed","current_version"=>$argv[1],"installed_version"=>$argv[2],"finished_at"=>date(DATE_ATOM),"backup"=>"'"$BACKUP_ROOT"'"]);' "$CURRENT" "$VERSION")"
"$PHP_BIN" -r '$p=$argv[1];$h=is_file($p)?json_decode(file_get_contents($p),true):[];array_unshift($h,["version"=>$argv[2],"installed_at"=>date(DATE_ATOM),"backup"=>$argv[3]]);file_put_contents($p,json_encode(array_slice($h,0,20),JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES));' "$STATUS_DIR/history.json" "$VERSION" "$BACKUP_ROOT/code-$STAMP.tar.gz"
chown "$WEB_USER":"$(id -gn "$WEB_USER")" "$STATUS_DIR/history.json"; chmod 640 "$STATUS_DIR/history.json"
UPDATE_APPLIED=0
rm -rf "$TMP"
trap - EXIT
echo "Prime Logic updated from $CURRENT to $VERSION"
