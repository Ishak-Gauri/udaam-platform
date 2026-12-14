#!/usr/bin/env bash
# Update dev.academy.udaan.global on the VPS:  bash deploy/deploy.sh
# git pull → install (website + API) → build (website + API) → new SQL migrations → reload PM2.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "▶ git pull";        git pull --ff-only
echo "▶ install";         npm install            # postinstall also installs server/
echo "▶ build";           npm run build          # next build + API build
echo "▶ migrations";      (cd server && npx tsx --env-file=.env src/scripts/migrate.ts) || echo "  (skipped: database not reachable)"
echo "▶ PM2 reload";      pm2 startOrReload deploy/ecosystem.config.cjs --update-env
pm2 save
echo "✓ Deployed — https://dev.academy.udaan.global"
