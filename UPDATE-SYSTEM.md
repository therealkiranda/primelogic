# Prime Logic signed update system

## Release signing

- GitHub Actions secret: `PRIMELOGIC_UPDATE_SIGNING_KEY` (Ed25519 PKCS#8 PEM private key).
- Public verification key: `backend/config/update-public.pem`.
- The private key is never packaged or copied to customer servers.
- Pushing a version tag such as `v1.0.1` starts `.github/workflows/sign-release.yml`.
- The workflow builds the React production assets, installs production Composer dependencies, creates `primelogic-update.zip`, computes SHA-256, verifies that the private key matches the embedded public key, signs the exact manifest bytes, and publishes `manifest.json`, `manifest.sig`, and the ZIP as GitHub Release assets.
- The release tag must match the root `VERSION` file. Do not create or push a tag until the release is approved.

## Admin update flow

Admin → Settings → System Updates calls authenticated Laravel endpoints. The backend downloads the latest GitHub release metadata, verifies the Ed25519 signature with the embedded public key, validates the manifest schema and tag, and displays the signed package checksum. The install endpoint is restricted to `super_admin`.

After a successful update, the running helper refreshes its installed root-owned copy from the newly verified release so later updates use the latest updater code. The web request does not run arbitrary shell commands. It can invoke only the fixed root-owned helper `/usr/local/sbin/primelogic-update` through a single-command sudoers rule. The helper independently repeats signature verification, validates the package SHA-256, takes code and MySQL backups, enables Laravel maintenance mode, applies the verified archive, runs migrations and clears Laravel caches. It preserves `backend/.env`, `backend/storage`, uploads and customer data. If applying code or migrations fails, the previous code is restored; the database backup is retained for manual recovery if a migration changed data.

## Install the helper on an existing HostPanel site

Run from the existing app deployment after pulling/extracting the updated source. Do not run the generic installer on a HostPanel-managed server.

```bash
sudo env APP_DIR=/home/primelogic/app WEB_USER=primelogic PHP_BIN=/usr/bin/php8.5 \
  bash /home/primelogic/app/scripts/install-updater-helper.sh
sudo visudo -cf /etc/sudoers.d/primelogic-updater
```

Use the actual PHP-FPM pool user and the matching CLI binary. The command above matches the current VM02 HostPanel deployment assumptions. Do not replace or edit HostPanel-generated Nginx configuration.

## First deployment / generic installer

The standalone `install.sh` installs the helper automatically for its `www-data` PHP-FPM user. It refuses to run if HostPanel is detected.

## Version policy

This source package targets `1.0.1`. Push the `v1.0.1` tag only after the GitHub Actions release workflow passes and the release assets are published.
