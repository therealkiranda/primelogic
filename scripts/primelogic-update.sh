#!/usr/bin/env bash
set -Eeuo pipefail
source /etc/primelogic-updater/config
ARTISAN="$APP_DIR/backend/artisan"
LOG_DIR="$APP_DIR/backend/storage/logs"
STATUS_DIR="$APP_DIR/backend/storage/app/updates"
LOG="$LOG_DIR/system-updates.log"
STATUS="$STATUS_DIR/status.json"
BACKUP_ROOT="/var/backups/primelogic"
TMP=""
CODE_BACKUP=""
DB_BACKUP=""
UPDATE_APPLIED=0
DB_NAME=""
DB_USER=""
DB_PASS=""
DB_HOST="127.0.0.1"
DB_PORT="3306"
PACKAGE_ROOT=""
mkdir -p "$LOG_DIR" "$STATUS_DIR" "$BACKUP_ROOT"
chmod 700 "$BACKUP_ROOT"
exec >>"$LOG" 2>&1
exec 9>/run/lock/primelogic-update.lock
flock -n 9 || exit 0

write_status() {
  "$PHP_BIN" -r '$p=$argv[1];$v=json_decode($argv[2],true);@mkdir(dirname($p),0775,true);file_put_contents($p,json_encode($v,JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES));' "$STATUS" "$1"
  chown "$WEB_USER":"$(id -gn "$WEB_USER")" "$STATUS"
  chmod 640 "$STATUS"
}
restore_previous() {
  if [[ "$UPDATE_APPLIED" -eq 1 ]]; then
    echo "Restoring previous application files."
    if [[ -n "$CODE_BACKUP" && -f "$CODE_BACKUP" ]]; then
      RESTORE_DIR="$(mktemp -d)"
      if tar -xzf "$CODE_BACKUP" -C "$RESTORE_DIR"; then
        rsync -a --delete --exclude='backend/.env' --exclude='backend/storage/' --exclude='.git/' --exclude='backend/public/storage' "$RESTORE_DIR/" "$APP_DIR/" || true
      fi
      rm -rf "$RESTORE_DIR"
    fi
    if [[ -n "$DB_BACKUP" && -f "$DB_BACKUP" && -n "$DB_NAME" && -n "$DB_USER" ]]; then
      echo "Restoring database backup."
      if ! gzip -dc "$DB_BACKUP" | MYSQL_PWD="$DB_PASS" mysql -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" "$DB_NAME"; then
        echo "CRITICAL: automatic database restore failed; backup retained at $DB_BACKUP"
      fi
    fi
    (cd "$APP_DIR/backend" && sudo -u "$WEB_USER" "$PHP_BIN" artisan optimize:clear) || true
    (cd "$APP_DIR/backend" && sudo -u "$WEB_USER" "$PHP_BIN" artisan up) || true
  fi
}
on_exit() {
  rc=$?
  if [[ "$rc" -ne 0 ]]; then
    restore_previous
    "$PHP_BIN" -r '$p=$argv[1];@mkdir(dirname($p),0775,true);file_put_contents($p,json_encode(["state"=>"failed","message"=>"Update failed. Review system-updates.log; backups are retained in /var/backups/primelogic.","finished_at"=>date(DATE_ATOM)],JSON_PRETTY_PRINT));' "$STATUS" || true
    chown "$WEB_USER":"$(id -gn "$WEB_USER")" "$STATUS" 2>/dev/null || true
    chmod 640 "$STATUS" 2>/dev/null || true
  fi
  if [[ -n "$TMP" && -d "$TMP" ]]; then rm -rf "$TMP"; fi
}
trap on_exit EXIT

fail() { echo "FAILED: $*"; return 1; }
[[ -x "$PHP_BIN" ]] || fail "Configured PHP CLI binary is unavailable."
for cmd in curl unzip rsync openssl base64 sha256sum tar gzip mysqldump mysql flock sort; do
  command -v "$cmd" >/dev/null 2>&1 || fail "Required command is missing: $cmd"
done
[[ -f "$ARTISAN" && -f "$APP_DIR/backend/.env" ]] || fail "Prime Logic application or backend/.env was not found."
id "$WEB_USER" >/dev/null 2>&1 || fail "Configured web user does not exist."
TMP="$(mktemp -d)"
API="https://api.github.com/repos/$REPOSITORY/releases/latest"
curl -fsSL --retry 3 -H "Accept: application/vnd.github+json" -H "User-Agent: PrimeLogic-Updater/1.0" "$API" -o "$TMP/release.json" || fail "Could not reach GitHub releases API."

asset_url() {
  "$PHP_BIN" -r '$j=json_decode(file_get_contents($argv[1]),true);foreach(($j["assets"]??[]) as $a)if(($a["name"]??"")===$argv[2]){echo $a["browser_download_url"];exit(0);}exit(1);' "$TMP/release.json" "$1"
}
for name in manifest.json manifest.sig; do
  url="$(asset_url "$name")" || fail "Release is missing $name."
  curl -fsSL --retry 3 "$url" -o "$TMP/$name" || fail "Could not download $name."
done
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
if [[ "$(printf '%s\n' "$CURRENT" "$VERSION" | sort -V | tail -n1)" != "$VERSION" || "$CURRENT" == "$VERSION" ]]; then
  fail "Release $VERSION is not newer than installed $CURRENT."
fi
write_status "$("$PHP_BIN" -r 'echo json_encode(["state"=>"downloading","current_version"=>$argv[1],"target_version"=>$argv[2],"started_at"=>date(DATE_ATOM)]);' "$CURRENT" "$VERSION")"
PACKAGE_URL="$(asset_url "$PACKAGE")" || fail "Release package is missing."
curl -fL --retry 3 "$PACKAGE_URL" -o "$TMP/$PACKAGE" || fail "Package download failed."
ACTUAL="$(sha256sum "$TMP/$PACKAGE" | awk '{print $1}')"
[[ "$ACTUAL" == "$HASH" ]] || fail "Package SHA-256 mismatch."

mkdir "$TMP/extract"
while IFS= read -r entry; do
  [[ "$entry" != /* && "$entry" != *../* && "$entry" != .. ]] || fail "Unsafe path found in update archive."
done < <(unzip -Z1 "$TMP/$PACKAGE")
unzip -q "$TMP/$PACKAGE" -d "$TMP/extract" || fail "Package archive is invalid."
# Accept both supported release layouts:
#   backend/artisan + VERSION
#   primelogic/backend/artisan + primelogic/VERSION
if [[ -f "$TMP/extract/backend/artisan" && -f "$TMP/extract/VERSION" ]]; then
  PACKAGE_ROOT="$TMP/extract"
elif [[ -f "$TMP/extract/primelogic/backend/artisan" && -f "$TMP/extract/primelogic/VERSION" ]]; then
  PACKAGE_ROOT="$TMP/extract/primelogic"
else
  echo "Archive root entries:"
  unzip -Z1 "$TMP/$PACKAGE" | head -n 40 || true
  fail "Package does not contain a valid Prime Logic application (expected backend/artisan and VERSION at archive root or under primelogic/)."
fi
# Laravel can operate with an empty views directory; ensure it exists even
# when a ZIP implementation omits empty directories from the archive.
mkdir -p "$PACKAGE_ROOT/backend/resources/views"
[[ "$(cat "$PACKAGE_ROOT/VERSION")" == "$VERSION" ]] || fail "Package VERSION does not match its signed manifest."

DBJSON="$(runuser -u "$WEB_USER" -- "$PHP_BIN" -r 'require $argv[1]."/vendor/autoload.php";$e=Dotenv\Dotenv::createImmutable($argv[1])->safeLoad();echo json_encode([$e["DB_DATABASE"]??"",$e["DB_USERNAME"]??"",$e["DB_PASSWORD"]??"",$e["DB_HOST"]??"127.0.0.1",$e["DB_PORT"]??"3306"]);' "$APP_DIR/backend")"
DB_NAME="$("$PHP_BIN" -r '$x=json_decode($argv[1],true);echo $x[0]??"";' "$DBJSON")"
DB_USER="$("$PHP_BIN" -r '$x=json_decode($argv[1],true);echo $x[1]??"";' "$DBJSON")"
DB_PASS="$("$PHP_BIN" -r '$x=json_decode($argv[1],true);echo $x[2]??"";' "$DBJSON")"
DB_HOST="$("$PHP_BIN" -r '$x=json_decode($argv[1],true);echo $x[3]??"127.0.0.1";' "$DBJSON")"
DB_PORT="$("$PHP_BIN" -r '$x=json_decode($argv[1],true);echo $x[4]??"3306";' "$DBJSON")"
[[ -n "$DB_NAME" && -n "$DB_USER" ]] || fail "Could not read database credentials; refusing update without a database backup."

STAMP="$(date +%Y%m%d-%H%M%S)"
CODE_BACKUP="$BACKUP_ROOT/code-$STAMP.tar.gz"
DB_BACKUP="$BACKUP_ROOT/db-$STAMP.sql.gz"
tar -czf "$CODE_BACKUP" --exclude='backend/.env' --exclude='backend/storage' --exclude='.git' -C "$APP_DIR" . || fail "Code backup failed."
chown root:root "$CODE_BACKUP"; chmod 600 "$CODE_BACKUP"
MYSQL_PWD="$DB_PASS" mysqldump --no-tablespaces --single-transaction --routines --triggers -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" "$DB_NAME" | gzip > "$DB_BACKUP" || fail "Database backup failed."
chown root:root "$DB_BACKUP"; chmod 600 "$DB_BACKUP"

(cd "$APP_DIR/backend" && sudo -u "$WEB_USER" "$PHP_BIN" artisan down --retry=60) || fail "Could not enable maintenance mode."
UPDATE_APPLIED=1
write_status "$("$PHP_BIN" -r 'echo json_encode(["state"=>"installing","current_version"=>$argv[1],"target_version"=>$argv[2],"started_at"=>date(DATE_ATOM)]);' "$CURRENT" "$VERSION")"
rsync -a --delete --exclude='backend/.env' --exclude='backend/storage/' --exclude='.git/' --exclude='node_modules/' --exclude='frontend/.env.production' --exclude='backend/public/storage' --exclude='backend/public/.well-known' "$PACKAGE_ROOT/" "$APP_DIR/" || fail "Could not copy verified update files."
mkdir -p "$APP_DIR/backend/resources/views"
chown -R "$WEB_USER":"$(id -gn "$WEB_USER")" "$APP_DIR/backend/app" "$APP_DIR/backend/bootstrap" "$APP_DIR/backend/config" "$APP_DIR/backend/database" "$APP_DIR/backend/public" "$APP_DIR/backend/routes" "$APP_DIR/backend/resources" "$APP_DIR/backend/vendor" "$APP_DIR/frontend" 2>/dev/null || true
(cd "$APP_DIR/backend" && sudo -u "$WEB_USER" "$PHP_BIN" artisan migrate --force) || fail "Database migrations failed; previous code and database will be restored."
(cd "$APP_DIR/backend" && sudo -u "$WEB_USER" "$PHP_BIN" artisan optimize:clear) || fail "Laravel cache clear failed."
(cd "$APP_DIR/backend" && sudo -u "$WEB_USER" "$PHP_BIN" artisan config:cache) || fail "Laravel config cache failed."
(cd "$APP_DIR/backend" && sudo -u "$WEB_USER" "$PHP_BIN" artisan route:cache) || fail "Laravel route cache failed."
(cd "$APP_DIR/backend" && sudo -u "$WEB_USER" "$PHP_BIN" artisan view:cache) || fail "Laravel view cache failed."
(cd "$APP_DIR/backend" && sudo -u "$WEB_USER" "$PHP_BIN" artisan queue:restart) || true
systemctl restart primelogic-queue.service 2>/dev/null || true
(cd "$APP_DIR/backend" && sudo -u "$WEB_USER" "$PHP_BIN" artisan up) || fail "Could not leave maintenance mode."
# Keep the root-owned systemd runner in sync with the verified application copy.
install -o root -g root -m 0755 "$APP_DIR/scripts/primelogic-update.sh" /usr/local/sbin/primelogic-update || fail "Could not refresh the installed updater runner."
cp "$APP_DIR/VERSION" "$BACKUP_ROOT/version-$STAMP.txt"
write_status "$("$PHP_BIN" -r 'echo json_encode(["state"=>"completed","current_version"=>$argv[1],"installed_version"=>$argv[2],"finished_at"=>date(DATE_ATOM),"backup"=>$argv[3]]);' "$CURRENT" "$VERSION")"
"$PHP_BIN" -r '$p=$argv[1];$h=is_file($p)?json_decode(file_get_contents($p),true):[];array_unshift($h,["version"=>$argv[2],"installed_at"=>date(DATE_ATOM),"backup"=>$argv[3]]);file_put_contents($p,json_encode(array_slice($h,0,20),JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES));' "$STATUS_DIR/history.json" "$VERSION" "$CODE_BACKUP"
chown "$WEB_USER":"$(id -gn "$WEB_USER")" "$STATUS_DIR/history.json"; chmod 640 "$STATUS_DIR/history.json"
UPDATE_APPLIED=0
trap - EXIT
rm -rf "$TMP"
echo "Prime Logic updated from $CURRENT to $VERSION"
