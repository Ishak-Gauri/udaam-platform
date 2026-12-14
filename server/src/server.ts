import { createApp } from "./app.js";
import { pingDb, pool } from "./config/db.js";
import { env } from "./config/env.js";
import { ensureStorage } from "./storage/storage.js";
import { logger } from "./utils/logger.js";

async function main() {
  try {
    const db = await pingDb();
    logger.info(`Connected to MySQL database "${env.DB_NAME}"`, { version: db.version });
  } catch (err) {
    logger.error(
      `Cannot connect to MySQL at ${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME}. ` +
        "Is XAMPP MySQL running and are DB_* values in server/.env correct?",
      { err: err as Error },
    );
    process.exit(1);
  }

  ensureStorage();

  // Started by `npm run dev` / `npm start` (scripts/run-all.mjs): the API is internal only and is
  // reached through the one public port (GATEWAY_URL). Run alone, it listens on all interfaces.
  const gatewayUrl = process.env.GATEWAY_URL?.replace(/\/$/, "");
  const host = process.env.API_HOST || (gatewayUrl ? "127.0.0.1" : undefined);
  const onListen = () =>
    logger.info(
      gatewayUrl ? `Udaan API ready at ${gatewayUrl}/api/v1` : `Udaan API listening on http://localhost:${port}/api/v1`,
    );
  // scripts/run-all.mjs picks a free internal port and passes it here (nothing to configure).
  const port = Number(process.env.API_INTERNAL_PORT) || env.PORT;
  const app = createApp();
  const server = host ? app.listen(port, host, onListen) : app.listen(port, onListen);

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

void main();
