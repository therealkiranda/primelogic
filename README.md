# Prime Logic Platform — v1.0.1

Prime Logic corporate website, software catalogue, customer portal, administration interface and Laravel licensing API.

- **Version:** `1.0.1`
- **Production domain:** `primelogic.com.np` and `www.primelogic.com.np`
- **Frontend:** React 18, TypeScript, Vite
- **Backend:** Laravel 12, PHP 8.2+
- **Database:** MySQL
- **Routes:** `/` website, `/admin` admin, `/portal` customer portal, `/api/*` API

## Deployment

### Existing HostPanel VM02

Read `HOSTPANEL-INSTALL.md`. Never run the generic `install.sh` on the existing HostPanel VM02. It is designed for a standalone Ubuntu server and can manage Nginx itself.

For a fresh app on an already configured HostPanel website, `scripts/install-hostpanel.sh` automates Laravel configuration, Composer, migrations, initial admin, frontend build/publication, permissions, cache optimization and secure updater helper installation. It refuses to overwrite an existing `backend/.env` and does not change HostPanel-managed Nginx, PHP, MySQL or SSL.

The HostPanel website must already point its document root to `backend/public`, and its database must already exist.

### Standalone Ubuntu

Use `install.sh` only on a standalone Ubuntu server where the installer is allowed to manage Nginx, PHP and MySQL.

## Main URLs

| URL | Purpose |
|---|---|
| `/` | Public website |
| `/products` | Software catalogue |
| `/login`, `/register` | Authentication |
| `/portal` | Customer workspace |
| `/admin` | Admin workspace |
| `/admin/settings` | Settings overview |
| `/admin/settings/updates` | Signed system updater |
| `/api/health` | Health and installed version |

## Git and signed releases

Repository: https://github.com/therealkiranda/primelogic

1. Commit and push the source changes to `main`.
2. Confirm the GitHub Actions workflow passes.
3. Create and push the matching version tag:

```bash
git tag -a v1.0.1 -m "Prime Logic v1.0.1"
git push origin main
git push origin v1.0.1
```

The release workflow builds the frontend, runs backend tests, creates `primelogic-update.zip`, computes its SHA-256, signs the manifest with Ed25519 and publishes the signed release assets. The GitHub Actions secret `PRIMELOGIC_UPDATE_SIGNING_KEY` must be an Ed25519 PKCS#8 private key matching `backend/config/update-public.pem`. Never commit or upload the private signing key.

Production updates are installed from **Admin → Settings → System Updates** or by running the root-owned signed updater wrapper:

```bash
sudo bash /home/primelogic/app/update.sh
```

The updater verifies the signature and checksum, backs up application code and MySQL, preserves `.env` and storage, applies migrations, rebuilds Laravel caches and attempts code/database rollback on failure. Backups are retained under `/var/backups/primelogic`.

For the first v1.0.1 rollout on the existing VM02, run the current installed updater after the signed GitHub Release is published:

```bash
sudo /usr/local/sbin/primelogic-update
```

The current v1.0.0 root-owned helper cannot refresh itself. After v1.0.1 installs successfully, refresh the helper once:

```bash
sudo env APP_DIR=/home/primelogic/app WEB_USER=primelogic PHP_BIN=/usr/bin/php8.5 bash /home/primelogic/app/scripts/install-updater-helper.sh
sudo visudo -cf /etc/sudoers.d/primelogic-updater
```

Later signed updates refresh the helper automatically. Do not run `install-hostpanel.sh` on an existing installation.

## Known implementation limits

This is a v1.0.1 foundation, not a production-certified SaaS commerce release. The admin settings categories now have dedicated routes and persist values through the Laravel settings API, but not every stored option is consumed by business logic. Product, order, customer, license, release, support and CMS screens still include demo/preview data or incomplete management actions. Payment gateway capture/webhooks, transactional email/password-reset delivery, admin MFA, protected software downloads, full licensing SDK/offline signature verification and full end-to-end browser acceptance tests remain incomplete. Do not accept real payments or distribute commercial license keys until those workflows are implemented and tested.

## Validation

On the target VM:

```bash
cd /home/primelogic/app/backend
/usr/bin/php8.5 artisan route:list --path=api
curl -fsS https://primelogic.com.np/up
curl -fsS https://primelogic.com.np/api/health
```

Never run `migrate:fresh` against production. Preserve the existing HostPanel-managed Nginx and SSL configuration.
