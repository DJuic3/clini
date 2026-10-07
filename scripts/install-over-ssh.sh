#!/usr/bin/env bash
# Copy this project to another machine over SSH and install it there.
# Linux (Ubuntu/Debian) uses bash on the server. Windows uses PowerShell.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

TARGET=""
SSH_PORT=""
IDENTITY=""
REMOTE_DIR=""
API_URL=""
ADMIN_URL=""
SEED=0
CREATE_SYSTEMD=1
USE_DOCKER_DB=1

usage() {
  cat <<'EOF'
Install CliniVoice AI on another machine over SSH.

Run this from the Mac Terminal, not from PowerShell.
The other machine can be Windows, or Ubuntu/Debian.
You need an SSH login that already works (a key, or a password you can type).
On Windows the account must be allowed to log in with OpenSSH.

Usage:
  bash scripts/install-over-ssh.sh USER@HOST [options]

Options:
  -i, --identity FILE   SSH private key
  -p, --port N          SSH port (default 22)
  --dir PATH            Install directory on the server (default: ~/clini)
  --admin-url URL       Public web admin URL (default: http://HOST:3000)
  --api-url URL         Public API URL. Leave unset to use the web app's /backend proxy.
  --seed-demo-data      Load the demo users (password Password123!, PIN 1234)
  --no-systemd          Do not create clini-voice-api and clini-voice-admin services
  --no-docker-db        Do not install or start the bundled MySQL container
  -h, --help            Show this help

Examples:
  bash scripts/install-over-ssh.sh YOUR_WINDOWS_USER@192.168.1.20 --seed-demo-data
  bash scripts/install-over-ssh.sh ubuntu@203.0.113.10 --seed-demo-data
  bash scripts/install-over-ssh.sh ubuntu@203.0.113.10 -i ~/.ssh/id_ed25519 --admin-url http://203.0.113.10:3000

First-time SSH key, if you do not have one yet:
  ssh-keygen -t ed25519 -f ~/.ssh/clini_install
  ssh-copy-id -i ~/.ssh/clini_install.pub ubuntu@203.0.113.10
  bash scripts/install-over-ssh.sh ubuntu@203.0.113.10 -i ~/.ssh/clini_install --seed-demo-data

What it installs:
  On Windows: Node.js 22 if needed, MariaDB, the API on port 4000, and the web admin on port 3000.
  On Ubuntu/Debian: Node.js 20 if needed, Docker MySQL, and the same two apps.
EOF
}

fail() {
  printf 'ERROR: %s\n' "$1" >&2
  exit 1
}

log() {
  printf '\n==> %s\n' "$1"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -i|--identity)
      IDENTITY="${2:-}"
      [[ -n "$IDENTITY" ]] || fail "--identity requires a file"
      shift 2
      ;;
    -p|--port)
      SSH_PORT="${2:-}"
      [[ -n "$SSH_PORT" ]] || fail "--port requires a number"
      shift 2
      ;;
    --dir)
      REMOTE_DIR="${2:-}"
      [[ -n "$REMOTE_DIR" ]] || fail "--dir requires a path"
      shift 2
      ;;
    --admin-url)
      ADMIN_URL="${2:-}"
      [[ -n "$ADMIN_URL" ]] || fail "--admin-url requires a URL"
      shift 2
      ;;
    --api-url)
      API_URL="${2:-}"
      [[ -n "$API_URL" ]] || fail "--api-url requires a URL"
      shift 2
      ;;
    --seed-demo-data)
      SEED=1
      shift
      ;;
    --no-systemd)
      CREATE_SYSTEMD=0
      shift
      ;;
    --no-docker-db)
      USE_DOCKER_DB=0
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    -*)
      fail "Unknown option: $1"
      ;;
    *)
      if [[ -n "$TARGET" ]]; then
        fail "Unexpected argument: $1"
      fi
      TARGET="$1"
      shift
      ;;
  esac
done

[[ -n "$TARGET" ]] || { usage; fail "Give the server as USER@HOST"; }
[[ "$TARGET" == *@* ]] || fail "Give the server as USER@HOST, for example ubuntu@203.0.113.10"

REMOTE_USER="${TARGET%@*}"
REMOTE_HOST="${TARGET#*@}"
[[ -n "$REMOTE_USER" && -n "$REMOTE_HOST" ]] || fail "Give the server as USER@HOST"

if [[ -z "$ADMIN_URL" ]]; then
  ADMIN_URL="http://${REMOTE_HOST}:3000"
fi

SSH_OPTS=(-o StrictHostKeyChecking=accept-new)
[[ -n "$SSH_PORT" ]] && SSH_OPTS+=(-p "$SSH_PORT")
[[ -n "$IDENTITY" ]] && SSH_OPTS+=(-i "$IDENTITY")

log "Checking SSH login to ${TARGET}"
install_windows() {
  local profile remote_dir seed_flag
  profile="$(ssh "${SSH_OPTS[@]}" "$TARGET" "powershell -NoProfile -Command \"[Environment]::GetFolderPath('UserProfile')\"" | tr -d '\r' | tail -n 1)"
  [[ -n "$profile" ]] || fail "Could not read the Windows user folder"

  if [[ -z "$REMOTE_DIR" ]]; then
    remote_dir="${profile}\\clini"
  elif [[ "$REMOTE_DIR" != /* && ! "$REMOTE_DIR" =~ ^[A-Za-z]: ]]; then
    remote_dir="${profile}\\${REMOTE_DIR}"
  else
    remote_dir="${REMOTE_DIR//\//\\}"
  fi

  log "Copying the project to ${TARGET}:${remote_dir}"
  ssh "${SSH_OPTS[@]}" "$TARGET" "powershell -NoProfile -Command \"New-Item -ItemType Directory -Force -Path '$remote_dir' | Out-Null\""

  COPYFILE_DISABLE=1 tar -C "$ROOT_DIR" -czf - \
    --exclude node_modules \
    --exclude .venv \
    --exclude .env \
    --exclude .next \
    --exclude dist \
    --exclude build \
    --exclude .dart_tool \
    --exclude Pods \
    --exclude .git \
    --exclude .DS_Store \
    --exclude __pycache__ \
    . | ssh "${SSH_OPTS[@]}" "$TARGET" "tar -xzf - -C \"$remote_dir\""

  seed_flag=0
  [[ "$SEED" -eq 1 ]] && seed_flag=1

  log "Installing Node.js, MariaDB, and the app on Windows"
  ssh "${SSH_OPTS[@]}" "$TARGET" "set \"CLINIVOICE_DIR=${remote_dir}\"&& set \"CLINIVOICE_ADMIN_URL=${ADMIN_URL}\"&& set \"CLINIVOICE_API_URL=${API_URL}\"&& set CLINIVOICE_SEED=${seed_flag}&& powershell -NoProfile -ExecutionPolicy Bypass -File \"%CLINIVOICE_DIR%\\scripts\\windows-remote-install.ps1\""

  cat <<EOF

Install finished on ${TARGET}.

Web admin:  ${ADMIN_URL}
API:        http://${REMOTE_HOST}:4000

The API and web admin start again when this Windows user logs on.
If a browser on another computer cannot connect, allow TCP ports 3000 and 4000 in Windows Firewall.
EOF

  if [[ "$SEED" -eq 1 ]]; then
    cat <<'EOF'

Demo login (change this before any real use):
  admin@clinivoice.local
  Password123!
  PIN 1234
EOF
  fi
}

if ! ssh "${SSH_OPTS[@]}" -o BatchMode=yes "$TARGET" "true"; then
  cat <<EOF >&2
SSH login failed.

If this machine has no key on the server yet, run:
  ssh-keygen -t ed25519 -f ~/.ssh/clini_install
  ssh-copy-id -i ~/.ssh/clini_install.pub ${TARGET}
  bash scripts/install-over-ssh.sh ${TARGET} -i ~/.ssh/clini_install --seed-demo-data
EOF
  exit 1
fi

windows_banner="$(ssh "${SSH_OPTS[@]}" "$TARGET" "cmd /c ver" 2>/dev/null || true)"
if [[ "$windows_banner" == *[Ww]indows* ]]; then
  install_windows
  exit 0
fi

if [[ -z "$REMOTE_DIR" ]]; then
  REMOTE_DIR="$(ssh "${SSH_OPTS[@]}" "$TARGET" 'printf %s "$HOME/clini"')"
elif [[ "$REMOTE_DIR" != /* ]]; then
  REMOTE_DIR="$(ssh "${SSH_OPTS[@]}" "$TARGET" "printf %s \"\$HOME/$(printf '%q' "$REMOTE_DIR")\"")"
fi

log "Copying the project to ${TARGET}:${REMOTE_DIR}"
ssh "${SSH_OPTS[@]}" "$TARGET" "mkdir -p $(printf '%q' "$REMOTE_DIR")"

RSYNC_RSH="ssh -o StrictHostKeyChecking=accept-new"
[[ -n "$SSH_PORT" ]] && RSYNC_RSH+=" -p $(printf '%q' "$SSH_PORT")"
[[ -n "$IDENTITY" ]] && RSYNC_RSH+=" -i $(printf '%q' "$IDENTITY")"

rsync -az --delete \
  -e "$RSYNC_RSH" \
  --exclude node_modules \
  --exclude .venv \
  --exclude .env \
  --exclude .next \
  --exclude dist \
  --exclude build \
  --exclude .dart_tool \
  --exclude Pods \
  --exclude .git \
  --exclude .DS_Store \
  --exclude __pycache__ \
  "${ROOT_DIR}/" \
  "${TARGET}:${REMOTE_DIR}/"

SETUP_ARGS=(--admin-url "$ADMIN_URL")
[[ -n "$API_URL" ]] && SETUP_ARGS+=(--api-url "$API_URL")
[[ "$SEED" -eq 1 ]] && SETUP_ARGS+=(--seed-demo-data)
[[ "$CREATE_SYSTEMD" -eq 1 ]] && SETUP_ARGS+=(--create-systemd --service-user "$REMOTE_USER")
[[ "$USE_DOCKER_DB" -eq 0 ]] && SETUP_ARGS+=(--no-docker-db)

# The bootstrap is a file on the server so a sudo password prompt can use the terminal.
ssh "${SSH_OPTS[@]}" "$TARGET" "cat > /tmp/clini-install-bootstrap.sh && chmod 700 /tmp/clini-install-bootstrap.sh" <<'REMOTE'
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

if ! command -v apt-get >/dev/null 2>&1; then
  echo "ERROR: This installer supports Ubuntu and Debian only." >&2
  exit 1
fi

echo "Installing system packages"
sudo apt-get update
sudo apt-get install -y ca-certificates curl git build-essential gnupg

NODE_MAJOR=0
if command -v node >/dev/null 2>&1; then
  NODE_MAJOR="$(node -p "Number(process.versions.node.split('.')[0])")"
fi
if [[ "$NODE_MAJOR" -lt 18 ]]; then
  echo "Installing Node.js 20"
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

if [[ "$USE_DOCKER_DB" -eq 1 ]]; then
  if ! command -v docker >/dev/null 2>&1; then
    echo "Installing Docker"
    curl -fsSL https://get.docker.com | sudo sh
  fi
  sudo usermod -aG docker "$USER"
fi

cd "$REMOTE_DIR"
if [[ "$USE_DOCKER_DB" -eq 1 ]]; then
  # The docker group was just granted, so this login does not have it yet.
  sudo -u "$USER" -g docker bash scripts/setup-linux-server.sh "$@"
else
  bash scripts/setup-linux-server.sh "$@"
fi

rm -f /tmp/clini-install-bootstrap.sh
REMOTE

NEEDS_TTY=0
if ! ssh "${SSH_OPTS[@]}" -o BatchMode=yes "$TARGET" "sudo -n true" >/dev/null 2>&1; then
  NEEDS_TTY=1
  echo "The server will ask for your sudo password."
fi

TTY_OPTS=()
[[ "$NEEDS_TTY" -eq 1 ]] && TTY_OPTS=(-tt)

log "Installing Node.js, Docker, MySQL, and the app on ${REMOTE_HOST}"
# shellcheck disable=SC2029
ssh "${TTY_OPTS[@]}" "${SSH_OPTS[@]}" "$TARGET" \
  "REMOTE_DIR=$(printf '%q' "$REMOTE_DIR") USE_DOCKER_DB=$(printf '%q' "$USE_DOCKER_DB") bash /tmp/clini-install-bootstrap.sh $(printf '%q ' "${SETUP_ARGS[@]}")"

cat <<EOF

Install finished on ${TARGET}.

Web admin:  ${ADMIN_URL}
API:        http://${REMOTE_HOST}:4000

On the server, open ports 3000 and 4000 if a firewall is on.
Do not open port 3306 to the public. MySQL is only for the app on that machine.

Check the services:
  ssh ${TARGET} 'sudo systemctl status clini-voice-api clini-voice-admin'
EOF

if [[ "$SEED" -eq 1 ]]; then
  cat <<'EOF'

Demo login (change this before any real use):
  admin@clinivoice.local
  Password123!
  PIN 1234
EOF
fi
