import mysql, {
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";
import { dbSslOption, env } from "./env.js";

/** Shared connection pool. Every query goes through here with `?` placeholders. */
export const pool: Pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  ssl: dbSslOption(),
  connectionLimit: env.DB_CONNECTION_LIMIT,
  waitForConnections: true,
  queueLimit: 0,
  charset: "utf8mb4_unicode_ci",
  timezone: "Z", // store and read DATETIME values as UTC
  dateStrings: false,
  enableKeepAlive: true,
  // Return TINYINT(1) columns as booleans.
  typeCast(field, next) {
    if (field.type === "TINY" && field.length === 1) {
      const value = field.string();
      return value === null ? null : value === "1";
    }
    return next();
  },
});

// Make NOW() and DATETIME values UTC on every connection, matching `timezone: "Z"`.
pool.on("connection", (conn) => {
  conn.query("SET time_zone = '+00:00'");
});

type Executor = Pool | PoolConnection;
export type SqlParam = string | number | bigint | boolean | Date | null | Buffer;

/** SELECT helper: returns typed rows. */
export async function query<T extends RowDataPacket>(
  sql: string,
  params: SqlParam[] = [],
  db: Executor = pool,
): Promise<T[]> {
  const [rows] = await db.query<T[]>(sql, params);
  return rows;
}

/** INSERT / UPDATE / DELETE helper: returns insertId and affectedRows. */
export async function execute(
  sql: string,
  params: SqlParam[] = [],
  db: Executor = pool,
): Promise<ResultSetHeader> {
  // `query` escapes every `?` value client-side (safe against SQL injection) and
  // avoids prepared-statement quirks with LIMIT on some MySQL/MariaDB versions.
  const [result] = await db.query<ResultSetHeader>(sql, params);
  return result;
}

/** Run several statements atomically. Rolls back if `fn` throws. */
export async function withTransaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** Quick connectivity check used at startup and by /health. */
export async function pingDb(): Promise<{ ok: true; version: string }> {
  const rows = await query<RowDataPacket & { version: string }>("SELECT VERSION() AS version");
  return { ok: true, version: rows[0]?.version ?? "unknown" };
}
