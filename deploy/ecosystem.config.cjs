/**
 * PM2 — the whole Udaan system as ONE process (website + admin panel + API):
 *   npm start  →  scripts/run-all.mjs start
 *     website on 127.0.0.1:4046 (WEB_PORT)   ·   API on PORT from server/.env (5045)
 * Nginx serves both on https://dev.academy.udaan.global (deploy/nginx-devacademy.conf).
 *
 *   pm2 startOrReload deploy/ecosystem.config.cjs --update-env && pm2 save
 */
const path = require("node:path");

module.exports = {
  apps: [
    {
      name: "dev.academy.udaan.global",
      cwd: path.resolve(__dirname, ".."),
      script: "scripts/run-all.mjs",
      args: "start",
      env: { NODE_ENV: "production", WEB_PORT: "4046" },
      kill_timeout: 5000,
      max_memory_restart: "1G",
      time: true,
    },
  ],
};
