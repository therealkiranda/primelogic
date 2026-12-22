# v1.0.1 rollout checklist

## 1. Update your Git working copy

Extract this source ZIP over the existing local Git clone (not over the live VM). Then:

```bash
git status
git add -A
git commit -m "Release Prime Logic v1.0.1"
git push origin main
```

The signed release workflow runs when the version tag is pushed; it performs the TypeScript build, PHPUnit checks, package creation and signature verification before publishing.

## 2. Confirm signing configuration

GitHub repository → Settings → Secrets and variables → Actions must contain `PRIMELOGIC_UPDATE_SIGNING_KEY`, an Ed25519 PKCS#8 private key that matches `backend/config/update-public.pem`.

Never place the private key in this ZIP, Git, the server `.env`, or a public issue.

## 3. Publish the signed release

Only when the signing secret is configured and you are ready to trigger the release workflow:

```bash
git tag -a v1.0.1 -m "Prime Logic v1.0.1"
git push origin v1.0.1
```

Confirm the GitHub Release contains exactly the signed release assets:
- `primelogic-update.zip`
- `manifest.json`
- `manifest.sig`

Do not create the tag if CI fails or the signing key check fails.

## 4. Install v1.0.1 on the existing VM02

Do not `git pull` the production app directory. The production updater must install the signed package so the frontend build and backend source switch together.

After the GitHub Release contains all three signed assets, run the currently installed updater on VM02:

```bash
sudo /usr/local/sbin/primelogic-update
```

Or use Admin → Settings → System Updates if the existing admin UI is available. The updater verifies the signature/checksum, backs up code and MySQL, preserves `.env` and storage, then installs the signed release.

The currently installed v1.0.0 helper is a separate root-owned copy and cannot update itself. After the first v1.0.1 update succeeds, refresh that copy once:

```bash
sudo env APP_DIR=/home/primelogic/app WEB_USER=primelogic PHP_BIN=/usr/bin/php8.5 bash /home/primelogic/app/scripts/install-updater-helper.sh
sudo visudo -cf /etc/sudoers.d/primelogic-updater
sudo -u primelogic sudo -n -l /usr/local/sbin/primelogic-update
```

Subsequent signed updates refresh the installed helper automatically.

Do not run the fresh-install scripts on the live site. Do not manually replace the HostPanel Nginx configuration.

## 5. SSL / hostname diagnostic

The site has both apex and `www` hostnames. Run this on VM02 to inspect the certificate actually served for each hostname and the HTTP redirect chain:

```bash
for host in primelogic.com.np www.primelogic.com.np; do
  echo
  echo "========== TLS CERTIFICATE: $host =========="
  timeout 15 openssl s_client -connect "$host:443" -servername "$host" -showcerts </dev/null 2>/dev/null |
    openssl x509 -noout -subject -issuer -dates -ext subjectAltName
  echo
  echo "========== HTTPS REDIRECTS: $host =========="
  curl -sSIL --max-time 20 "https://$host/admin" | grep -iE '^(HTTP/|location:|server:|strict-transport-security:)' || true
done
```

A valid certificate must be currently within its validity dates and its SAN list must cover the exact hostname. The `www` and apex redirect destinations must also be covered by the certificate. Do not renew or replace the HostPanel certificate until this output identifies a real certificate mismatch/expiry/chain problem.

If Chrome still shows a red X, capture the exact message/error code shown when tapping that icon. A successful HTTPS page fetch from another network does not prove that the phone sees the same DNS route or certificate chain.
