# Prime Logic 1.0.3

## Fixed
- Update runner: PHP now writes a request file; a root systemd path unit runs the helper.
- "Too Many Attempts": inline throttles shared one counter; each route now has its own.
- Release builds had no API base URL (.env.production is not in Git); now defaults to /api.
- Updater no longer runs app vendor code as root and keeps .well-known.
- Settings cards open real pages; System Updates has its own route.
- /api/health reads VERSION; licence hashes hidden.

## Publish (your machine)
    bash publish.sh
Wait for the "Build and sign" GitHub Action to finish.

## One-time server upgrade (the old helper cannot be replaced from the panel)
    mkdir /tmp/pl && cd /tmp/pl
    B=https://github.com/therealkiranda/primelogic/releases/download/v1.0.3
    for f in primelogic-update.zip manifest.json manifest.sig; do curl -fLO $B/$f; done
    base64 -d manifest.sig > sig.bin
    sudo openssl pkeyutl -verify -pubin -inkey /etc/primelogic-updater/public.pem -rawin -in manifest.json -sigfile sig.bin
    sha256sum primelogic-update.zip; grep sha256 manifest.json   # must match
    unzip -q primelogic-update.zip scripts/*
    sudo APP_DIR=/home/primelogic/app WEB_USER=primelogic PHP_BIN=/usr/bin/php8.5 bash scripts/install-updater-helper.sh
    sudo systemctl start primelogic-update.service
    cat /home/primelogic/app/VERSION
    sudo tail -30 /home/primelogic/app/backend/storage/logs/system-updates.log

## Added in this round (still 1.0.3)
- Products, orders, customers, licences, support and audit log use the live API.
- Order set to "paid" issues licence keys, shown once.
- Releases page and portal Downloads removed.

## Still open
- Public catalogue, cart, checkout (bank transfer) and customer portal are not connected to the API.
- Password reset waits for Resend. CMS unchanged, including its alert buttons.
