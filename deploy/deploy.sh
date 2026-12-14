#!/usr/bin/env bash
# Update devacademy.udaan.global on the VPS:  bash deploy/deploy.sh
# git pull → build website → build API → apply new SQL migrations → reload PM2.
set -euo pipefail
cd "$(dirname "$0")/.."

install() { if [ -f package-lock.json ]; then npm ci; else npm install; fi; }

echo "▶ git pull";            git pull --ff-only
echo "▶ website: install";    install
echo "▶ website: build";      npm run build
echo "▶ API: install";        (cd server && install)
echo "▶ API: build";          (cd server && npm run build)
echo "▶ API: migrations";     (cd server && npx tsx --env-file=.env src/scripts/migrate.ts)
echo "▶ PM2 reload";          pm2 startOrReload deploy/ecosystem.config.cjs --update-env
pm2 save
echo "✓ Deployed. Check: curl -s https://devacademy.udaan.global/api/v1/health"
