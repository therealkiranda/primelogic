# Prime Logic Platform — v1.0.0

Single-server Prime Logic corporate website, software catalogue, customer account area, administration interface and licensing API.

- **Domain:** `primelogic.com.np`
- **Hosting:** VM02 only; one HostPanel website
- **Frontend:** React 18 + TypeScript + Vite
- **Backend:** Laravel 12 + PHP 8.2+ (installer configures PHP 8.3)
- **Database:** MySQL on the same server
- **Routes:** `/` website, `/admin` administration UI, `/portal` customer UI, `/api/*` Laravel API
- **Version:** `1.0.0`

## Install

**For the existing HostPanel VM02 site, do not run `sudo bash install.sh`.** The generic installer assumes PHP 8.3, installs MySQL/Nginx packages, and rewrites the Nginx vhost. Follow `HOSTPANEL-INSTALL.md` and apply Nginx changes through HostPanel's supported custom configuration mechanism.

The generic `install.sh` is intended only for a standalone Ubuntu server where it can manage the Nginx vhost itself.

The installer installs/checks server packages, configures MySQL, asks for the initial administrator credentials, installs Laravel dependencies, migrates and seeds the database, builds React, places Vite assets in Laravel's `public/assets/` and the SPA document in `public/spa/index.html` while preserving Laravel's `public/index.php`, configures a single-domain Nginx virtual host, and enables the Laravel queue worker and scheduler.

The application is installed under `/home/primelogic/app` by default. Laravel's `.env`, `vendor`, storage and application source are outside the public document root. Nginx serves only `backend/public`; Laravel retains `public/index.php` as the front controller and the React build is stored under `public/spa` plus `public/assets`.

The installer expects an existing DNS record for `primelogic.com.np` pointing to VM02. If a valid Let's Encrypt certificate already exists at `/etc/letsencrypt/live/primelogic.com.np/`, it configures HTTPS. Otherwise, issue/enable the certificate through HostPanel/Certbot after installation.

## URLs

| URL | Purpose |
|---|---|
| `/` | Public website |
| `/products` | Software catalogue |
| `/login`, `/register` | Customer authentication |
| `/portal` | Customer workspace (authenticated) |
| `/admin` | Admin workspace (admin/super_admin only) |
| `/api/public/config` | Public platform configuration |
| `/api/public/products` | Public product catalogue |
| `/api/licenses/activate` | License activation endpoint |
| `/api/licenses/validate` | License validation endpoint |

## Git versioning and updates

Repository: https://github.com/therealkiranda/primelogic

The repository supplied for v1.0.0 was empty when this release was prepared. The installer initializes a local Git repository at `/home/primelogic/app` and configures the GitHub remote. After installation, push the initial commit to the empty GitHub repository:

```bash
cd /home/primelogic/app
git push -u origin main --tags
```

The installer creates the initial `v1.0.0` tag locally. For later releases, create tags from clean, tested commits, for example `git tag -a v1.0.1 -m "Prime Logic v1.0.1" && git push origin main --tags`.

For subsequent updates, after pushing a new commit/tag to GitHub:

```bash
sudo APP_DIR=/home/primelogic/app bash /home/primelogic/app/update.sh latest
# or a specific tag:
sudo APP_DIR=/home/primelogic/app bash /home/primelogic/app/update.sh v1.0.1
```

`update.sh` fetches Git refs, refuses dirty working trees, creates a database dump before migrations, builds the frontend, runs Laravel migrations, refreshes caches and restarts the queue worker. It preserves `.env`, storage and the database. A code rollback is attempted if Composer, frontend build or migration fails; database rollback is intentionally not automatic because reversing arbitrary migrations can destroy newer data. Restore the generated SQL dump only after reviewing the failed migration.

## Current implementation limits

This is v1.0.0 foundation, not a production-certified SaaS commerce release. Login and registration call Laravel; customer/admin route shells enforce server-side authentication checks. The customer portal and most admin dashboard tables still contain presentation/demo data and are not yet fully connected to their APIs. The public catalogue currently has a static frontend data source, while the backend catalogue endpoints are available. Payment gateway capture/webhooks, transactional email/password-reset delivery, MFA, protected software downloads, full release distribution, licensing SDKs/offline signature verification and full end-to-end browser acceptance tests are not complete. Do not treat the admin interface as a fully operational back office until the remaining screens are wired to the Laravel endpoints. Do not accept real payments or distribute commercial license keys until those workflows are implemented and tested.

## Validation

Run on the target VM after install:

```bash
cd /home/primelogic/app/backend
php artisan test
php artisan route:list --path=api
curl -fsS https://primelogic.com.np/up
curl -fsS https://primelogic.com.np/api/public/config
```

Never run `migrate:fresh` on a live database. Keep GitHub credentials/deploy keys and license signing keys out of the repository. The Nginx vhost is customized for Laravel; HostPanel may overwrite it if the site is regenerated, so verify the active vhost after HostPanel changes.
