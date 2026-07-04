#!/usr/bin/env bash
set -euo pipefail

ROOT_USER="${MYSQL_ROOT_USER:-root}"
ROOT_PASSWORD="${MYSQL_ROOT_PASSWORD:-}"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "Bootstrapping CliniVoice MySQL database..."

if [[ -n "$ROOT_PASSWORD" ]]; then
  mysql -u"$ROOT_USER" -p"$ROOT_PASSWORD" < "$ROOT_DIR/infra/mysql/bootstrap.sql"
else
  mysql -u"$ROOT_USER" < "$ROOT_DIR/infra/mysql/bootstrap.sql"
fi

echo "Running migrations..."
cd "$ROOT_DIR"
npm run db:migrate
npm run db:seed

echo "MySQL setup complete."
