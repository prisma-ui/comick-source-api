#!/usr/bin/env bash
set -euo pipefail

MODE="${1:---docker}"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$APP_DIR"

case "$MODE" in
  --docker)
    echo "[VPS Deploy] Building and starting Hono API with Docker Compose..."
    docker compose up -d --build
    sleep 2
    curl -fsS "http://127.0.0.1:${PORT:-3000}/api/ping" && echo ""
    echo "[VPS Deploy] Done (Docker)."
    ;;
  --pm2)
    echo "[VPS Deploy] Installing dependencies and building single-file bundle..."
    npm ci
    npm run build
    echo "[VPS Deploy] Starting/reloading with PM2..."
    if pm2 describe comick-source-api >/dev/null 2>&1; then
      pm2 reload ecosystem.config.cjs --update-env
    else
      pm2 start ecosystem.config.cjs
    fi
    pm2 save
    sleep 1
    curl -fsS "http://127.0.0.1:${PORT:-3000}/api/ping" && echo ""
    echo "[VPS Deploy] Done (PM2)."
    ;;
  *)
    echo "Usage: $0 [--docker | --pm2]"
    exit 1
    ;;
esac
