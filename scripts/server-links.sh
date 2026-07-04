#!/usr/bin/env bash
set -euo pipefail

HOST="${SERVER_HOST:-}"
SCHEME="${SERVER_SCHEME:-http}"
ADMIN_PORT="${ADMIN_PORT:-3000}"
API_PORT="${API_PORT:-4000}"
NO_PORTS=0

usage() {
  cat <<'EOF'
Print CliniVoice AI server links.

Usage:
  bash scripts/server-links.sh [options]

Options:
  --host HOST        Server IP or domain, e.g. 192.168.1.20 or example.com
  --https           Use https links
  --http            Use http links
  --admin-port N    Web admin port, default 3000
  --api-port N      API port, default 4000
  --no-ports        Do not include ports in URLs, useful behind Nginx/Apache
  -h, --help        Show this help

Examples:
  bash scripts/server-links.sh --host 192.168.1.20
  bash scripts/server-links.sh --host example.com --https --no-ports
  bash scripts/server-links.sh --host example.com --https --admin-port 443 --api-port 4000
EOF
}

detect_host() {
  if [[ -n "$HOST" ]]; then
    return
  fi

  if command -v hostname >/dev/null 2>&1; then
    HOST="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
  fi

  if [[ -z "$HOST" ]]; then
    HOST="YOUR_SERVER_IP"
  fi
}

url_for() {
  local port="$1"
  local path="${2:-}"

  if [[ "$NO_PORTS" -eq 1 ]]; then
    printf '%s://%s%s\n' "$SCHEME" "$HOST" "$path"
    return
  fi

  printf '%s://%s:%s%s\n' "$SCHEME" "$HOST" "$port" "$path"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --host)
      HOST="${2:-}"
      [[ -n "$HOST" ]] || { echo "ERROR: --host requires a value" >&2; exit 1; }
      shift 2
      ;;
    --https)
      SCHEME="https"
      shift
      ;;
    --http)
      SCHEME="http"
      shift
      ;;
    --admin-port)
      ADMIN_PORT="${2:-}"
      [[ -n "$ADMIN_PORT" ]] || { echo "ERROR: --admin-port requires a value" >&2; exit 1; }
      shift 2
      ;;
    --api-port)
      API_PORT="${2:-}"
      [[ -n "$API_PORT" ]] || { echo "ERROR: --api-port requires a value" >&2; exit 1; }
      shift 2
      ;;
    --no-ports)
      NO_PORTS=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "ERROR: Unknown option: $1" >&2
      usage
      exit 1
      ;;
  esac
done

detect_host

ADMIN_BASE="$(url_for "$ADMIN_PORT")"
API_BASE="$(url_for "$API_PORT")"

cat <<EOF
CliniVoice AI links

Web admin:
  Home:        $ADMIN_BASE
  Dashboard:   $(url_for "$ADMIN_PORT" "/dashboard")
  Voice test:  $(url_for "$ADMIN_PORT" "/voice-test")
  Users:       $(url_for "$ADMIN_PORT" "/users")
  New user:    $(url_for "$ADMIN_PORT" "/users/new")
  Models:      $(url_for "$ADMIN_PORT" "/models")
  Facilities:  $(url_for "$ADMIN_PORT" "/facilities")
  Protocols:   $(url_for "$ADMIN_PORT" "/protocols")
  Encounters:  $(url_for "$ADMIN_PORT" "/encounters")
  Referrals:   $(url_for "$ADMIN_PORT" "/referrals")

API:
  Base:        $API_BASE
  Health:      $(url_for "$API_PORT" "/health")
  Login:       $(url_for "$API_PORT" "/auth/login")
  Assistant:   $(url_for "$API_PORT" "/assistant/ask")
  Users API:   $(url_for "$API_PORT" "/users")
  Models API:  $(url_for "$API_PORT" "/models")

Quick health check:
  curl "$(url_for "$API_PORT" "/health")"
EOF
