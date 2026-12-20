#!/usr/bin/env bash
set -Eeuo pipefail
if [[ ${EUID:-$(id -u)} -ne 0 ]]; then
  echo "Run with sudo: sudo bash update.sh"
  exit 1
fi
if [[ $# -ne 0 ]]; then
  echo "Manual refs and Git checkouts are disabled. Updates must come from a signed GitHub release."
  exit 1
fi
if [[ ! -x /usr/local/sbin/primelogic-update ]]; then
  echo "Secure updater is not installed. Run scripts/install-updater-helper.sh as root first."
  exit 1
fi
exec /usr/local/sbin/primelogic-update
