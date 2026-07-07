#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
API_URL="${NEXT_PUBLIC_API_URL:-}"
ADMIN_URL="${WEB_ADMIN_URL:-http://localhost:3000}"
USE_DOCKER_DB=1
RUN_SEED=0
INSTALL_PACKAGES=0
CREATE_SYSTEMD=0
SERVICE_USER="${SUDO_USER:-$USER}"

usage() {
  cat <<'EOF'
CliniVoice AI Linux server setup

Run from anywhere inside the cloned project:
  bash scripts/setup-linux-server.sh [options]

Options:
  --api-url URL          Public API URL for direct browser access (optional).
                         Leave unset to use the /backend proxy on the web app.
  --admin-url URL        Public web admin URL for reset links, e.g. https://admin.example.com
  --no-docker-db        Do not start the bundled MySQL Docker container
  --seed-demo-data      Run demo seed scripts after migrations
  --install-packages    Install basic Ubuntu/Debian packages with apt
  --create-systemd      Create systemd services for API and web admin
  --service-user USER   Linux user for systemd services (default: current/sudo user)
  -h, --help            Show this help

Examples:
  bash scripts/setup-linux-server.sh --api-url http://YOUR_SERVER_IP:4000
  bash scripts/setup-linux-server.sh --install-packages --seed-demo-data
  bash scripts/setup-linux-server.sh --create-systemd --service-user ubuntu

Notes:
  - Requires Node.js 18+ and npm.
  - Docker is optional, but needed if you want the script to start MySQL for you.
  - If .env already exists, the script will not overwrite your secrets.
EOF
}

log() {
  printf '\n==> %s\n' "$1"
}

fail() {
  printf 'ERROR: %s\n' "$1" >&2
  exit 1
}

command_exists() {
  command -v "$1" >/dev/null 2>&1
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --api-url)
      API_URL="${2:-}"
      [[ -n "$API_URL" ]] || fail "--api-url requires a value"
      shift 2
      ;;
    --admin-url)
      ADMIN_URL="${2:-}"
      [[ -n "$ADMIN_URL" ]] || fail "--admin-url requires a value"
      shift 2
      ;;
    --no-docker-db)
      USE_DOCKER_DB=0
      shift
      ;;
    --seed-demo-data)
      RUN_SEED=1
      shift
      ;;
    --install-packages)
      INSTALL_PACKAGES=1
      shift
      ;;
    --create-systemd)
      CREATE_SYSTEMD=1
      shift
      ;;
    --service-user)
      SERVICE_USER="${2:-}"
      [[ -n "$SERVICE_USER" ]] || fail "--service-user requires a value"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      fail "Unknown option: $1"
      ;;
  esac
done

cd "$APP_DIR"

if [[ "$INSTALL_PACKAGES" -eq 1 ]]; then
  log "Installing basic Linux packages"
  command_exists apt-get || fail "--install-packages currently supports Ubuntu/Debian apt-get only"
  sudo apt-get update
  sudo apt-get install -y ca-certificates curl git build-essential
fi

log "Checking Node.js and npm"
command_exists node || fail "Node.js is not installed. Install Node.js 18+ first."
command_exists npm || fail "npm is not installed. Install npm first."

NODE_MAJOR="$(node -p "Number(process.versions.node.split('.')[0])")"
if [[ "$NODE_MAJOR" -lt 18 ]]; then
  fail "Node.js 18+ is required. Current version: $(node -v)"
fi

log "Preparing .env"
if [[ ! -f ".env" ]]; then
  cp ".env.example" ".env"
  JWT_SECRET="$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")"
  API_URL="$API_URL" ADMIN_URL="$ADMIN_URL" JWT_SECRET="$JWT_SECRET" node <<'NODE'
const fs = require('fs');
const envPath = '.env';
let text = fs.readFileSync(envPath, 'utf8');
const updates = {
  JWT_SECRET: process.env.JWT_SECRET,
  WEB_ADMIN_URL: process.env.ADMIN_URL,
  API_PROXY_TARGET: 'http://127.0.0.1:4000',
};
if (process.env.API_URL) {
  updates.NEXT_PUBLIC_API_URL = process.env.API_URL;
  updates.EXPO_PUBLIC_API_URL = process.env.API_URL;
} else {
  text = text.replace(/^NEXT_PUBLIC_API_URL=.*\n/m, '');
  text = text.replace(/^EXPO_PUBLIC_API_URL=.*\n/m, '');
}
for (const [key, value] of Object.entries(updates)) {
  const line = `${key}=${value}`;
  const pattern = new RegExp(`^${key}=.*$`, 'm');
  text = pattern.test(text) ? text.replace(pattern, line) : `${text.trimEnd()}\n${line}\n`;
}
fs.writeFileSync(envPath, text);
NODE
  echo "Created .env from .env.example"
else
  echo ".env already exists, leaving it unchanged"
fi

if [[ "$USE_DOCKER_DB" -eq 1 ]]; then
  log "Starting bundled MySQL with Docker Compose"
  if command_exists docker; then
    if docker compose version >/dev/null 2>&1; then
      docker compose -f infra/docker-compose.yml up -d
      echo "Waiting for MySQL container health..."
      for _ in {1..60}; do
        STATUS="$(docker inspect --format='{{.State.Health.Status}}' clini_voice_mysql 2>/dev/null || true)"
        [[ "$STATUS" == "healthy" ]] && break
        sleep 2
      done
    else
      fail "Docker is installed, but 'docker compose' is not available"
    fi
  else
    fail "Docker is not installed. Install Docker or rerun with --no-docker-db and configure MySQL in .env."
  fi
else
  log "Skipping Docker MySQL"
  echo "Make sure MySQL is running and .env MYSQL_* values are correct."
fi

log "Installing npm dependencies"
if [[ -f package-lock.json ]]; then
  npm ci
else
  npm install
fi

log "Running database migrations"
npm run db:migrate

if [[ "$RUN_SEED" -eq 1 ]]; then
  log "Running demo seed data"
  npm run db:seed
  npm run db:seed:patients
else
  echo "Skipping demo seed data. Use --seed-demo-data if this is a demo/staging server."
fi

log "Building project"
npm run build:shared
npm run build:api
rm -rf apps/web-admin/.next
npm run build:admin

if [[ "$CREATE_SYSTEMD" -eq 1 ]]; then
  log "Creating systemd services"
  command_exists systemctl || fail "systemctl is not available on this server"
  sudo tee /etc/systemd/system/clini-voice-api.service >/dev/null <<EOF
[Unit]
Description=CliniVoice AI API
After=network.target

[Service]
Type=simple
User=$SERVICE_USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm run start --workspace=@clini_voice_ai/api
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

  sudo tee /etc/systemd/system/clini-voice-admin.service >/dev/null <<EOF
[Unit]
Description=CliniVoice AI Web Admin
After=network.target clini-voice-api.service

[Service]
Type=simple
User=$SERVICE_USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm run start --workspace=@clini_voice_ai/web-admin
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

  sudo systemctl daemon-reload
  sudo systemctl enable clini-voice-api clini-voice-admin
  sudo systemctl restart clini-voice-api clini-voice-admin
  echo "Created and started systemd services: clini-voice-api, clini-voice-admin"
fi

cat <<EOF

Setup complete.

To run manually:
  npm run start --workspace=@clini_voice_ai/api
  npm run start --workspace=@clini_voice_ai/web-admin

Default ports:
  API:       http://localhost:4000
  Web admin: http://localhost:3000

If you created systemd services:
  sudo systemctl status clini-voice-api
  sudo systemctl status clini-voice-admin
  sudo journalctl -u clini-voice-api -f
  sudo journalctl -u clini-voice-admin -f

Important:
  Edit .env for your production domain, MySQL credentials, and JWT_SECRET.
EOF
