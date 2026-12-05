#!/usr/bin/env bash
set -euo pipefail

# Safe 1-command deploy script (run directly inside your Proxmox Ubuntu/Debian VM/LXC)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SYSTEM_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_PROD="${SYSTEM_DIR}/apps/adapt-ipaas/.env.production"

if command -v pveversion >/dev/null 2>&1; then
  echo "ERROR: Detected Proxmox VE hypervisor (pveversion). Run this inside a VM/LXC, not on the Proxmox host!"
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  apt-get update && apt-get install -y curl ca-certificates
  curl -fsSL https://get.docker.com | sh
fi

if [ ! -f "$ENV_PROD" ]; then
  cp "${SYSTEM_DIR}/apps/adapt-ipaas/.env.production.example" "$ENV_PROD"
  echo "Created $ENV_PROD — review MONGODB_URI (default: bundled mongo container) + AI keys and re-run this script."
  exit 1
fi

cd "$SYSTEM_DIR"
PROFILE="tunnel-quick"
if grep -qE '^TUNNEL_TOKEN=.+' "$ENV_PROD"; then
  PROFILE="tunnel-custom"
fi

docker compose --profile "$PROFILE" up -d --build
docker compose --profile "$PROFILE" ps

if [ "$PROFILE" = "tunnel-quick" ]; then
  echo "Waiting for public Quick Tunnel link..."
  sleep 5
  docker compose logs --no-color tunnel-quick | grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -n 1 || true
fi
