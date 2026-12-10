import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { execute, query } from "../config/db.js";

interface RefreshRow extends RowDataPacket {
  id: number;
  admin_id: number;
  expires_at: Date;
  revoked_at: Date | null;
}

interface ResetRow extends RowDataPacket {
  id: number;
  admin_id: number;
  expires_at: Date;
  used_at: Date | null;
}

// ---- Refresh tokens --------------------------------------------------------

export async function insertRefreshToken(input: {
  adminId: number;
  tokenHash: string;
  expiresAt: Date;
  userAgent?: string;
  ip?: string;
}, db?: PoolConnection) {
  await execute(
    `INSERT INTO refresh_tokens (admin_id, token_hash, expires_at, user_agent, ip_address)
     VALUES (?, ?, ?, ?, ?)`,
    [
      input.adminId,
      input.tokenHash,
      input.expiresAt,
      input.userAgent?.slice(0, 255) ?? null,
      input.ip?.slice(0, 45) ?? null,
    ],
    db,
  );
}

export async function findRefreshToken(tokenHash: string, db?: PoolConnection) {
  const rows = await query<RefreshRow>(
    // FOR UPDATE locks the row inside a transaction so a token can only be rotated once.
    `SELECT id, admin_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = ? LIMIT 1${db ? " FOR UPDATE" : ""}`,
    [tokenHash],
    db,
  );
  return rows[0];
}

export async function revokeRefreshToken(id: number, db?: PoolConnection) {
  await execute("UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE id = ? AND revoked_at IS NULL", [id], db);
}

export async function revokeRefreshTokenByHash(tokenHash: string) {
  await execute(
    "UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE token_hash = ? AND revoked_at IS NULL",
    [tokenHash],
  );
}

/** Used after a password reset or a detected token reuse: log out every device. */
export async function revokeAllForAdmin(adminId: number, db?: PoolConnection) {
  await execute(
    "UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE admin_id = ? AND revoked_at IS NULL",
    [adminId],
    db,
  );
}

// ---- Password reset tokens -------------------------------------------------

export async function insertResetToken(adminId: number, tokenHash: string, expiresAt: Date) {
  // Only one valid reset link at a time.
  await execute(
    "UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE admin_id = ? AND used_at IS NULL",
    [adminId],
  );
  await execute(
    "INSERT INTO password_reset_tokens (admin_id, token_hash, expires_at) VALUES (?, ?, ?)",
    [adminId, tokenHash, expiresAt],
  );
}

export async function findResetToken(tokenHash: string, db: PoolConnection) {
  const rows = await query<ResetRow>(
    "SELECT id, admin_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ? LIMIT 1 FOR UPDATE",
    [tokenHash],
    db,
  );
  return rows[0];
}

export async function markResetTokenUsed(id: number, db: PoolConnection) {
  await execute("UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ?", [id], db);
}
