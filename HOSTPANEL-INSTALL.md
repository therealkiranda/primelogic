# Prime Logic v1.0.5 — HostPanel deployment notes

Target: existing HostPanel site `primelogic.com.np` on VM02.
Site user: `primelogic`; private app path: `/home/primelogic/app`.

**Do not run the generic `install.sh` on this HostPanel server.** It assumes PHP 8.3, installs MySQL/Nginx packages, and rewrites the Nginx vhost. This conflicts with the existing HostPanel-managed configuration. The installer has been guarded to refuse execution when `/opt/hostpanel` exists.

## 1. Extract source privately

Upload this ZIP outside `public_html`, for example to `/home/primelogic/tmp/`. The ZIP contains a top-level `primelogic/` directory.

```bash
sudo install -d -o primelogic -g primelogic -m 0750 /home/primelogic/app
sudo -u primelogic unzip -q /home/primelogic/tmp/primelogic-v1.0.0-hostpanel.zip -d /home/primelogic/app
sudo rsync -a /home/primelogic/app/primelogic/ /home/primelogic/app/
sudo rm -rf /home/primelogic/app/primelogic
```

## 2. Build frontend and install Laravel dependencies

Use the existing Node 24, Composer and the site's working PHP CLI/FPM version (PHP 8.5 on the current VM02 setup). Do not install another PHP or MySQL service.

```bash
sudo -u primelogic bash -lc '
cd /home/primelogic/app/frontend
printf "VITE_API_BASE_URL=/api\nVITE_DEMO_MODE=false\nVITE_CONTACT_EMAIL=info@primelogic.com.np\n" > .env.production
npm install --no-audit --no-fund
npm run typecheck
npm run build
'

sudo -u primelogic bash -lc '
cd /home/primelogic/app/backend
composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader
'
```

## 3. Configure Laravel

```bash
sudo -u primelogic cp /home/primelogic/app/backend/.env.example /home/primelogic/app/backend/.env
sudo -u primelogic nano /home/primelogic/app/backend/.env
```

Set production `APP_KEY`, `APP_URL=https://primelogic.com.np`, `APP_DEBUG=false`, database credentials, and secure session settings. Create the database and user using the existing MySQL service. Set `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_EMAIL`, and a strong `INITIAL_ADMIN_PASSWORD` before the first seed.

```bash
sudo -u primelogic bash -lc '
cd /home/primelogic/app/backend
php artisan key:generate --force
php artisan migrate --force
php artisan db:seed --force
'
```

Remove `INITIAL_ADMIN_PASSWORD` from `.env` immediately after the initial admin is created. Never run `migrate:fresh` against production.

Generate and retain a dedicated Ed25519 licensing key pair. The private key must remain only in this Laravel service; the public key is returned by `/api/public/config` for product adapters.

```bash
php -r '$pair=sodium_crypto_sign_keypair(); printf("LICENSE_SIGNING_SECRET=%s\\nLICENSE_PUBLIC_KEY=%s\\n", base64_encode(sodium_crypto_sign_secretkey($pair)), base64_encode(sodium_crypto_sign_publickey($pair)));'
```

Put both values into `.env` and protect the file. Do not regenerate them after licenses have been issued. License activation returns HTTP 503 until the private signing key is configured.

Password reset emails require a real SMTP mailer. `MAIL_MAILER=log` is intentionally treated as unconfigured and the API returns 503 rather than claiming an email was delivered. Set `MAIL_MAILER=smtp`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_ENCRYPTION`, and `MAIL_FROM_ADDRESS` before enabling password resets.

Set the public manual payment details in Admin → Settings → Commerce. Checkout creates an order and marks payment pending; it does not collect money. The admin must verify the bank transfer and mark the order paid before the platform issues licenses.

## 4. Publish Vite build into Laravel public directory

```bash
sudo install -d -o primelogic -g www-data -m 0755 /home/primelogic/app/backend/public/spa /home/primelogic/app/backend/public/assets
sudo install -o primelogic -g www-data -m 0644 /home/primelogic/app/frontend/dist/index.html /home/primelogic/app/backend/public/spa/index.html
sudo rsync -a --delete /home/primelogic/app/frontend/dist/assets/ /home/primelogic/app/backend/public/assets/
sudo rsync -a --exclude=index.html --exclude=assets/ /home/primelogic/app/frontend/dist/ /home/primelogic/app/backend/public/
```

Laravel's document root must be `/home/primelogic/app/backend/public`, not the private app root.

## 5. HostPanel/Nginx integration

Update the existing site's Nginx/custom configuration using HostPanel's supported custom directives mechanism. Required behavior:

- document root `/home/primelogic/app/backend/public`; index `index.php`
- serve static files directly
- send PHP requests to the existing PHP-FPM 8.5 pool socket `/run/php/primelogic85.sock` (verify the live HostPanel site configuration before applying)
- fall back for non-file frontend routes such as `/admin` and `/portal` to `/index.php?$query_string`
- route `/api/*` to Laravel
- preserve existing `server_name`, ACME challenge, SSL certificate/key, security headers and HostPanel-managed logs
- remove the Node proxy to `127.0.0.1:3000` only when the new app is ready to switch

Do not replace HostPanel-generated Nginx files with a hand-written vhost. The exact custom-config syntax must be confirmed for the installed HostPanel version.

Validate after applying changes through HostPanel:

```bash
sudo nginx -t
sudo systemctl reload nginx
curl -fsS https://primelogic.com.np/up
curl -fsS https://primelogic.com.np/api/health
curl -I https://primelogic.com.np/
curl -I https://primelogic.com.np/admin
```

## 6. Install the signed update runner (required for Admin → Settings → System Updates)

The updater runs as a root-owned helper with a narrowly scoped sudoers rule. It verifies the Ed25519 manifest signature and SHA-256 package hash, creates code and MySQL backups, enables Laravel maintenance mode, applies migrations, and restores the previous code and database if an update fails. It preserves `.env` and `backend/storage`.

Confirm the actual PHP-FPM pool user and PHP 8.5 CLI binary from the live HostPanel configuration. The current VM02 setup uses the dedicated PHP 8.5 pool and CLI binary shown below; do not change HostPanel's Nginx files.

```bash
sudo env APP_DIR=/home/primelogic/app WEB_USER=primelogic PHP_BIN=/usr/bin/php8.5 bash /home/primelogic/app/scripts/install-updater-helper.sh
sudo visudo -cf /etc/sudoers.d/primelogic-updater
```

## Validation limits

PHP syntax passed for 43 files; shell syntax passed for `install.sh` and `update.sh`; ZIP integrity passed. Frontend dependency installation/build, Composer/PHPUnit, live Nginx routing and browser acceptance tests were not run in the packaging environment. This is not a production-certified commercial platform; see `AUDIT-REPORT.md` for incomplete functionality.
