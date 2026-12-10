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

  const server = createApp().listen(env.PORT, () => {
    logger.info(`Udaan API listening on http://localhost:${env.PORT}/api/v1`);
  });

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
