#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ ! -d node_modules ]]; then
  echo "Installing dependencies..."
  npm install
fi

if [[ ! -d packages/shared/dist ]]; then
  echo "Building shared package..."
  npm run build:shared
fi

echo "Starting API on http://localhost:4000"
npm run dev:api &
API_PID=$!

cleanup() {
  kill "$API_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

sleep 2

if ! curl -sf http://localhost:4000/health >/dev/null; then
  echo "API did not start. Check MySQL is running, then run:"
  echo "  npm run db:up"
  echo "  npm run db:migrate"
  exit 1
fi

echo "Starting admin web on http://localhost:3000"
npm run dev:admin
