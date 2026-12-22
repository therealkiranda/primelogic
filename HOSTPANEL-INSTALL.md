# Prime Logic v1.0.1 — HostPanel deployment notes

Target: existing HostPanel site `primelogic.com.np` on VM02.
Site user: `primelogic`; private app path: `/home/primelogic/app`.

**Do not run the generic `install.sh` on this HostPanel server.** It assumes PHP 8.3, installs MySQL/Nginx packages, and rewrites the Nginx vhost. This conflicts with the existing HostPanel-managed configuration. The installer has been guarded to refuse execution when `/opt/hostpanel` exists.

## Automated HostPanel installation

For a fresh installation on an already configured HostPanel website, use the included installer. It provisions Laravel, the database connection, admin account, frontend build, public assets, permissions, caches and signed updater helper. It does **not** install/replace Nginx, PHP, MySQL, HostPanel, or the SSL certificate.

Before running it:
- Create the MySQL database and database user in HostPanel.
- Set the HostPanel site's document root to `/home/primelogic/app/backend/public`.
- Confirm the site's PHP-FPM pool and PHP CLI version.
- Extract the source into `/home/primelogic/app`, owned by the website user.

Example for VM02:

```bash
sudo chown -R primelogic:primelogic /home/primelogic/app
sudo env APP_DIR=/home/primelogic/app SITE_USER=primelogic WEB_USER=www-data WEB_GROUP=www-data PHP_BIN=/usr/bin/php8.5 DOMAIN=primelogic.com.np bash /home/primelogic/app/scripts/install-hostpanel.sh
```

The installer refuses to overwrite an existing `backend/.env`. It is for a fresh application setup, not an upgrade. Existing installations must use Git + the signed updater workflow.

## Existing HostPanel deployment

For the first v1.0.1 rollout on the existing VM02, install the signed release using the currently installed helper, then reinstall the root-owned updater helper once so its installed copy includes the helper self-refresh fix. Do not run `install.sh` or `install-hostpanel.sh` against the existing live app. Thereafter, signed updates refresh the helper automatically.

The HostPanel Nginx configuration remains managed by HostPanel. The installer verifies the document root and runs `nginx -t`, but never edits the generated vhost or changes SSL certificates.

## Validation limits

The changed PHP files and shell scripts were syntax-checked. Frontend dependency installation/build could not complete in the packaging environment because the npm registry download timed out. GitHub Actions must pass TypeScript build and PHPUnit before the `v1.0.1` signed release is published. Live VM02 Nginx, HostPanel, Android Chrome and SSL acceptance tests still need to be run. See `AUDIT-REPORT.md` for known incomplete functionality.
