/**
 * Create / update the Udaan tables on ANY MySQL/MariaDB server (another XAMPP, a VPS, …).
 * Reads server/database/NNN_*.sql in order and runs the ones not run before on this database.
 * Works with whatever DB_NAME is in .env — the `USE udaan_admin_local;` lines are ignored.
 *
 *   npm run db:migrate -- --status                     show what has / hasn't been applied
 *   npm run db:migrate -- --user=root --password=      apply (use an account that may CREATE/ALTER)
 *   npm run db:migrate -- --user=root --create-db      also create the database if it is missing
 *
 * Real installs get NO sample content: 002_seed.sql (4 demo courses + 12 demo videos) and
 * 003_app_user.sql (example DB user) are skipped. Only the required roles are added.
 * Add --with-sample-data if you really want the demo courses/videos.
 *
 * Every file is safe to run twice (IF NOT EXISTS everywhere), and applied files are recorded in
 * the table `schema_migrations`, so running this again later only applies new files.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import mysql, { type RowDataPacket } from "mysql2/promise";
import { dbSslOption, env } from "../config/env.js";

// Options work with or without leading dashes: `--user=root` or `user=root`.
// (New npm versions reject unknown --flags after `npm run x --`, so `npm run x -- user=root` is the safe form.)
const flags = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^-+/, "").split("=");
    return [k, v.length ? v.join("=") : "true"];
  }),
) as Record<string, string>;

const DIR = join(fileURLToPath(new URL(".", import.meta.url)), "../../database");
const SKIP_UNLESS_SAMPLE = new Set(["002_seed.sql", "003_app_user.sql"]);
const withSample = flags["with-sample-data"] === "true";
const dbName = flags.database ?? env.DB_NAME;

if (!/^[A-Za-z0-9_]+$/.test(dbName)) {
  console.error(`Invalid database name "${dbName}".`);
  process.exit(1);
}

// One role only: "admin" (full access). Website members are in the users table, not here.
const ROLES_SQL = `INSERT IGNORE INTO roles (name, description) VALUES ('admin', 'Admin: full access to the admin panel');`;

async function main() {
  const base = {
    host: flags.host ?? env.DB_HOST,
    port: Number(flags.port ?? env.DB_PORT),
    user: flags.user ?? env.DB_USER,
    password: flags.password ?? (flags.user ? "" : env.DB_PASSWORD),
    ssl: dbSslOption(),
    multipleStatements: true, // migration files contain many statements
    charset: "utf8mb4_unicode_ci",
  };

  if (flags["create-db"] === "true") {
    const c = await mysql.createConnection(base);
    await c.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await c.end();
    console.log(`Database ${dbName} is ready.`);
  }

  const conn = await mysql.createConnection({ ...base, database: dbName });
  console.log(`Connected to ${base.host}:${base.port} / ${dbName} as ${base.user}\n`);

  await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(120) NOT NULL PRIMARY KEY,
    applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

  const [doneRows] = await conn.query<RowDataPacket[]>("SELECT name FROM schema_migrations");
  const done = new Set(doneRows.map((r) => String(r.name)));
  const files = (await readdir(DIR)).filter((f) => /^\d{3}_[\w-]+\.sql$/.test(f)).sort();

  if (flags.status === "true") {
    for (const f of files) {
      const state = done.has(f) ? "applied" : SKIP_UNLESS_SAMPLE.has(f) && !withSample ? "skipped (sample)" : "PENDING";
      console.log(`  ${state.padEnd(17)} ${f}`);
    }
    await conn.end();
    return;
  }

  let applied = 0;
  for (const f of files) {
    if (done.has(f)) continue;
    if (SKIP_UNLESS_SAMPLE.has(f) && !withSample) {
      console.log(`  skip     ${f}  (sample data / example user)`);
      continue;
    }
    // Drop "USE some_db;" so the file runs on the database chosen in .env.
    const sql = (await readFile(join(DIR, f), "utf8")).replace(/^\s*USE\s+[`\w]+\s*;\s*$/gim, "");
    process.stdout.write(`  apply    ${f} … `);
    try {
      await conn.query(sql);
      await conn.query("INSERT INTO schema_migrations (name) VALUES (?)", [f]);
      console.log("ok");
      applied++;
    } catch (err) {
      console.log("FAILED");
      throw err;
    }
    if (f === "001_schema.sql") {
      await conn.query(ROLES_SQL); // roles are required for admin accounts
      console.log("  seed     role (admin)");
    }
  }
  await conn.query(ROLES_SQL).catch(() => undefined);

  console.log(applied ? `\nDone — ${applied} file(s) applied.` : "\nNothing to do — the database is up to date.");
  console.log("Next: npm run create-admin  (first admin account)");
  await conn.end();
}

main().catch((err: { code?: string; message?: string }) => {
  if (err.code === "ER_ACCESS_DENIED_ERROR") console.error("\nAccess denied — check --user/--password (or DB_USER/DB_PASSWORD in .env).");
  else if (err.code === "ER_BAD_DB_ERROR") console.error(`\nDatabase "${dbName}" doesn't exist. Add --create-db (with a user that may create databases).`);
  else if (err.code === "ER_TABLEACCESS_DENIED_ERROR" || err.code === "ER_DBACCESS_DENIED_ERROR")
    console.error("\nThis user may not create/alter tables. Run with --user=root (or another admin DB user).");
  else if (err.code === "ECONNREFUSED") console.error(`\nCan't reach MySQL at ${flags.host ?? env.DB_HOST}:${flags.port ?? env.DB_PORT}. Is it running? Right port?`);
  else console.error("\n" + (err.message ?? String(err)));
  process.exit(1);
});
