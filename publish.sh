#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
V="$(cat VERSION)"
git add -A
git commit -m "Release Prime Logic v$V"
git tag "v$V"
git push origin main "v$V"
