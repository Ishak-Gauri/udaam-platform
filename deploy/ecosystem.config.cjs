/**
 * PM2 config for devacademy.udaan.global (VPS).
 *   Website (Next.js)  → 127.0.0.1:4045
 *   API (Express)      → port from server/.env (PORT=5045)
 * Nginx sends /api/* to the API and everything else to the website (deploy/nginx-devacademy.conf).
 *
 *   pm2 startOrReload deploy/ecosystem.config.cjs --update-env && pm2 save
 */
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");

module.exports = {
  apps: [
    {
      name: "dev.devacademy.udaan.global",
      cwd: ROOT,
      script: "node_modules/next/dist/bin/next",
      args: "start -p 4045 -H 127.0.0.1",
      env: { NODE_ENV: "production" },
      max_memory_restart: "600M",
      time: true,
    },
    {
      name: "dev.devacademy.udaan.global-api",
      cwd: path.join(ROOT, "server"),
      script: "dist/server.js",
      node_args: "--env-file=.env",
      env: { NODE_ENV: "production" },
      max_memory_restart: "400M",
      time: true,
    },
  ],
};
