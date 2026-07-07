#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "Cleaning previous Next.js build..."
rm -rf apps/web-admin/.next

echo "Building shared + admin..."
npm run build:shared
npm run build:admin

cat <<'EOF'

Admin rebuild complete.

On the server, restart the web admin process, for example:
  sudo systemctl restart clini-voice-admin

Then hard-refresh the browser (Ctrl+Shift+R) or open a private window.

Verify a page chunk loads:
  curl -I http://YOUR_HOST:82/_next/static/chunks/app/page-*.js
  (should be HTTP 200, not 400)
EOF
