/**
 * npm run db:check
 * Confirms the connection works and that the schema/seed files were imported.
 */
import type { RowDataPacket } from "mysql2/promise";
import { pingDb, pool, query } from "../config/db.js";
import { env } from "../config/env.js";

const TABLES = [
  "roles",
  "admins",
  "refresh_tokens",
  "password_reset_tokens",
  "categories",
  "videos",
  "video_chapters",
  "audit_logs",
];

console.log(
  `Connecting to ${env.DB_HOST}:${env.DB_PORT} / database "${env.DB_NAME}" as "${env.DB_USER}"` +
    ` (password ${env.DB_PASSWORD ? "set" : "EMPTY"}, TLS ${env.DB_SSL})`,
);

try {
  const { version } = await pingDb();
  console.log(`✓ Connected to ${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME} (server ${version})`);

  const existing = await query<RowDataPacket & { name: string }>(
    "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?",
    [env.DB_NAME],
  );
  const names = new Set(existing.map((r) => r.name));
  const missing = TABLES.filter((t) => !names.has(t));
  if (missing.length) {
    console.log(`✗ Missing tables: ${missing.join(", ")} — import database/001_schema.sql`);
    process.exitCode = 1;
  } else {
    console.log("✓ All tables present");
    for (const t of ["roles", "admins", "categories", "videos", "video_chapters"]) {
      const [row] = await query<RowDataPacket & { n: number }>(`SELECT COUNT(*) AS n FROM \`${t}\``);
      console.log(`  ${t.padEnd(16)} ${row?.n ?? 0} rows`);
    }
  }
} catch (err) {
  console.error("✗ Database connection failed:", (err as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
