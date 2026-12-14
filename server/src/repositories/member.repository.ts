import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { execute, query, type SqlParam } from "../config/db.js";

export interface MemberRow extends RowDataPacket {
  id: number;
  name: string;
  username: string;
  email: string;
  phone: string | null;
  password_hash: string;
  /** Old-site hash (md5/sha1/sha256) for imported users who have not logged in yet. */
  legacy_password: string | null;
  legacy_password_algo: string | null;
  status: "active" | "inactive";
  last_login_at: Date | null;
  created_at: Date;
}

export interface MemberAccessRow extends RowDataPacket {
  user_id: number;
  category_id: number;
  category_name: string;
  category_slug: string;
  category_color: string;
  expires_at: Date | null;
}

const SELECT_MEMBER = `SELECT id, name, username, email, phone, password_hash, legacy_password, legacy_password_algo, status, last_login_at, created_at FROM users`;

export async function findMemberById(id: number) {
  return (await query<MemberRow>(`${SELECT_MEMBER} WHERE id = ? LIMIT 1`, [id]))[0];
}

export async function findMemberByLogin(login: string) {
  return (await query<MemberRow>(`${SELECT_MEMBER} WHERE username = ? OR email = ? LIMIT 1`, [login, login]))[0];
}

/** Imported members can also sign in with their old-site username (may match more than one user). */
export async function findMembersByLegacyUsername(login: string) {
  return query<MemberRow>(`${SELECT_MEMBER} WHERE legacy_username = ? ORDER BY status = 'active' DESC, id LIMIT 5`, [login]);
}

export async function memberExists(username: string, email: string, exceptId?: number) {
  const rows = await query<RowDataPacket & { id: number }>(
    `SELECT id FROM users WHERE (username = ? OR email = ?) ${exceptId ? "AND id <> ?" : ""} LIMIT 1`,
    exceptId ? [username, email, exceptId] : [username, email],
  );
  return rows.length > 0;
}

export async function listMembers(f: { search?: string; status?: string; categoryId?: number; page: number; limit: number }) {
  const where: string[] = [];
  const params: SqlParam[] = [];
  if (f.categoryId) {
    // Users with current access to this course (uses idx_access_category_user)
    where.push(`EXISTS (SELECT 1 FROM user_category_access ca
                        WHERE ca.user_id = u.id AND ca.category_id = ?
                          AND (ca.expires_at IS NULL OR ca.expires_at > UTC_TIMESTAMP()))`);
    params.push(f.categoryId);
  }
  if (f.status) {
    where.push("u.status = ?");
    params.push(f.status);
  }
  if (f.search) {
    const term = `%${f.search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    where.push("(u.name LIKE ? OR u.username LIKE ? OR u.email LIKE ?)");
    params.push(term, term, term);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [rows, totals] = await Promise.all([
    query<MemberRow>(
      `SELECT u.id, u.name, u.username, u.email, u.phone, u.status, u.last_login_at, u.created_at
       FROM users u ${whereSql}
       ORDER BY u.created_at DESC, u.id DESC
       LIMIT ? OFFSET ?`,
      [...params, f.limit, (f.page - 1) * f.limit],
    ),
    query<RowDataPacket & { total: number }>(`SELECT COUNT(*) AS total FROM users u ${whereSql}`, params),
  ]);
  return { rows, total: Number(totals[0]?.total ?? 0) };
}

export async function insertMember(m: {
  name: string;
  username: string;
  email: string;
  phone: string | null;
  passwordHash: string;
  createdBy: number;
}, db?: PoolConnection) {
  const r = await execute(
    "INSERT INTO users (name, username, email, phone, password_hash, created_by) VALUES (?, ?, ?, ?, ?, ?)",
    [m.name, m.username, m.email, m.phone, m.passwordHash, m.createdBy],
    db,
  );
  return r.insertId;
}

export async function updateMember(
  id: number,
  m: { name: string; username: string; email: string; phone: string | null; status: "active" | "inactive" },
  db?: PoolConnection,
) {
  await execute(
    "UPDATE users SET name = ?, username = ?, email = ?, phone = ?, status = ? WHERE id = ?",
    [m.name, m.username, m.email, m.phone, m.status, id],
    db,
  );
}

export async function updateMemberPassword(id: number, hash: string, db?: PoolConnection) {
  // A new password always replaces any old-site hash left from the import.
  await execute(
    "UPDATE users SET password_hash = ?, legacy_password = NULL, legacy_password_algo = NULL WHERE id = ?",
    [hash, id],
    db,
  );
}

export async function touchMemberLogin(id: number) {
  await execute("UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?", [id]);
}

// ---- Course access ---------------------------------------------------------

/** Access rows for the given users (expired grants included; caller decides). */
export async function listAccessFor(userIds: number[]) {
  if (userIds.length === 0) return [];
  return query<MemberAccessRow>(
    `SELECT a.user_id, a.category_id, c.name AS category_name, c.slug AS category_slug, c.color AS category_color, a.expires_at
     FROM user_category_access a
     JOIN categories c ON c.id = a.category_id
     WHERE a.user_id IN (${userIds.map(() => "?").join(",")})
     ORDER BY c.sort_order, c.created_at, c.id`,
    userIds,
  );
}

/** Replace a user's course list in one transaction. */
export async function replaceAccess(
  userId: number,
  grants: { categoryId: number; expiresAt: Date | null }[],
  grantedBy: number,
  db: PoolConnection,
) {
  await execute("DELETE FROM user_category_access WHERE user_id = ?", [userId], db);
  for (const g of grants) {
    await execute(
      "INSERT INTO user_category_access (user_id, category_id, granted_by, expires_at) VALUES (?, ?, ?, ?)",
      [userId, g.categoryId, grantedBy, g.expiresAt],
      db,
    );
  }
}

/** True if the user has a current (not expired) grant for the category. */
export async function hasCategoryAccess(userId: number, categoryId: number) {
  const rows = await query<RowDataPacket & { ok: number }>(
    `SELECT 1 AS ok FROM user_category_access
     WHERE user_id = ? AND category_id = ? AND (expires_at IS NULL OR expires_at > UTC_TIMESTAMP())
     LIMIT 1`,
    [userId, categoryId],
  );
  return rows.length > 0;
}

// ---- Single-video access ---------------------------------------------------

export interface MemberVideoAccessRow extends RowDataPacket {
  user_id: number;
  video_id: number;
  video_title: string;
  category_id: number;
  category_name: string;
  category_color: string;
  expires_at: Date | null;
}

export async function listVideoAccessFor(userIds: number[]) {
  if (userIds.length === 0) return [];
  return query<MemberVideoAccessRow>(
    `SELECT a.user_id, a.video_id, v.title AS video_title, c.id AS category_id, c.name AS category_name,
            c.color AS category_color, a.expires_at
     FROM user_video_access a
     JOIN videos v ON v.id = a.video_id
     JOIN categories c ON c.id = v.category_id
     WHERE a.user_id IN (${userIds.map(() => "?").join(",")})
     ORDER BY v.title`,
    userIds,
  );
}

export async function replaceVideoAccess(
  userId: number,
  grants: { videoId: number; expiresAt: Date | null }[],
  grantedBy: number,
  db: PoolConnection,
) {
  await execute("DELETE FROM user_video_access WHERE user_id = ?", [userId], db);
  for (const g of grants) {
    await execute(
      "INSERT INTO user_video_access (user_id, video_id, granted_by, expires_at) VALUES (?, ?, ?, ?)",
      [userId, g.videoId, grantedBy, g.expiresAt],
      db,
    );
  }
}

/** True if the user may watch this video: whole-course access OR single-video access. */
export async function canWatchVideo(userId: number, videoId: number, categoryId: number) {
  const rows = await query<RowDataPacket & { ok: number }>(
    `SELECT 1 AS ok FROM user_category_access
       WHERE user_id = ? AND category_id = ? AND (expires_at IS NULL OR expires_at > UTC_TIMESTAMP())
     UNION ALL
     SELECT 1 AS ok FROM user_video_access
       WHERE user_id = ? AND video_id = ? AND (expires_at IS NULL OR expires_at > UTC_TIMESTAMP())
     LIMIT 1`,
    [userId, categoryId, userId, videoId],
  );
  return rows.length > 0;
}

// ---- Member sessions -------------------------------------------------------

interface MemberTokenRow extends RowDataPacket {
  id: number;
  user_id: number;
  expires_at: Date;
  revoked_at: Date | null;
}

export async function insertMemberToken(t: {
  userId: number;
  tokenHash: string;
  expiresAt: Date;
  userAgent?: string;
  ip?: string;
}, db?: PoolConnection) {
  await execute(
    `INSERT INTO member_refresh_tokens (user_id, token_hash, expires_at, user_agent, ip_address)
     VALUES (?, ?, ?, ?, ?)`,
    [t.userId, t.tokenHash, t.expiresAt, t.userAgent?.slice(0, 255) ?? null, t.ip?.slice(0, 45) ?? null],
    db,
  );
}

export async function findMemberToken(tokenHash: string, db: PoolConnection) {
  return (
    await query<MemberTokenRow>(
      "SELECT id, user_id, expires_at, revoked_at FROM member_refresh_tokens WHERE token_hash = ? LIMIT 1 FOR UPDATE",
      [tokenHash],
      db,
    )
  )[0];
}

export async function revokeMemberToken(id: number, db?: PoolConnection) {
  await execute("UPDATE member_refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE id = ? AND revoked_at IS NULL", [id], db);
}

export async function revokeMemberTokenByHash(tokenHash: string) {
  await execute(
    "UPDATE member_refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE token_hash = ? AND revoked_at IS NULL",
    [tokenHash],
  );
}

export async function revokeAllMemberTokens(userId: number, db?: PoolConnection) {
  await execute(
    "UPDATE member_refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL",
    [userId],
    db,
  );
}

export function toPublicMember(m: MemberRow, access: MemberAccessRow[] = [], videoAccess: MemberVideoAccessRow[] = []) {
  const now = Date.now();
  return {
    id: m.id,
    name: m.name,
    username: m.username,
    email: m.email,
    phone: m.phone,
    status: m.status,
    lastLoginAt: m.last_login_at,
    createdAt: m.created_at,
    courses: access
      .filter((a) => a.user_id === m.id)
      .map((a) => ({
        categoryId: a.category_id,
        name: a.category_name,
        slug: a.category_slug,
        color: a.category_color,
        expiresAt: a.expires_at,
        active: !a.expires_at || a.expires_at.getTime() > now,
      })),
    videos: videoAccess
      .filter((a) => a.user_id === m.id)
      .map((a) => ({
        videoId: a.video_id,
        title: a.video_title,
        categoryId: a.category_id,
        categoryName: a.category_name,
        categoryColor: a.category_color,
        expiresAt: a.expires_at,
        active: !a.expires_at || a.expires_at.getTime() > now,
      })),
  };
}
