import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { execute, query, type SqlParam } from "../config/db.js";

export type RequestStatus = "pending" | "approved" | "rejected";
export type RequestScope = "video" | "course";

export interface RequestRow extends RowDataPacket {
  id: number;
  user_id: number;
  user_name: string;
  user_username: string;
  user_email: string;
  user_phone: string | null;
  scope: RequestScope;
  video_id: number | null;
  video_title: string | null;
  category_id: number;
  category_name: string;
  category_color: string;
  message: string | null;
  status: RequestStatus;
  granted_scope: RequestScope | null;
  admin_note: string | null;
  handled_by_name: string | null;
  handled_at: Date | null;
  created_at: Date;
}

const SELECT_REQUEST = `
  SELECT r.id, r.user_id, u.name AS user_name, u.username AS user_username, u.email AS user_email,
         u.phone AS user_phone, r.scope, r.video_id, v.title AS video_title, r.category_id,
         c.name AS category_name, c.color AS category_color, r.message, r.status, r.granted_scope,
         r.admin_note, a.name AS handled_by_name, r.handled_at, r.created_at
  FROM access_requests r
  JOIN users u ON u.id = r.user_id
  JOIN categories c ON c.id = r.category_id
  LEFT JOIN videos v ON v.id = r.video_id
  LEFT JOIN admins a ON a.id = r.handled_by`;

export async function insertRequest(r: {
  userId: number;
  scope: RequestScope;
  videoId: number | null;
  categoryId: number;
  message: string | null;
}) {
  const res = await execute(
    "INSERT INTO access_requests (user_id, scope, video_id, category_id, message) VALUES (?, ?, ?, ?, ?)",
    [r.userId, r.scope, r.videoId, r.categoryId, r.message],
  );
  return res.insertId;
}

/** An open request for the same thing by the same user, if any. */
export async function findPendingDuplicate(userId: number, scope: RequestScope, videoId: number | null, categoryId: number) {
  const rows = await query<RowDataPacket & { id: number }>(
    `SELECT id FROM access_requests
     WHERE user_id = ? AND status = 'pending' AND scope = ? AND category_id = ?
       AND ${videoId === null ? "video_id IS NULL" : "video_id = ?"}
     LIMIT 1`,
    videoId === null ? [userId, scope, categoryId] : [userId, scope, categoryId, videoId],
  );
  return rows[0]?.id;
}

export async function listRequestsForUser(userId: number) {
  return query<RequestRow>(`${SELECT_REQUEST} WHERE r.user_id = ? ORDER BY r.created_at DESC LIMIT 100`, [userId]);
}

export async function listRequests(f: {
  status?: RequestStatus;
  search?: string;
  categoryId?: number;
  page: number;
  limit: number;
}) {
  const where: string[] = [];
  const params: SqlParam[] = [];
  if (f.status) {
    where.push("r.status = ?");
    params.push(f.status);
  }
  if (f.categoryId) {
    where.push("r.category_id = ?");
    params.push(f.categoryId);
  }
  if (f.search) {
    const term = `%${f.search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    where.push("(u.name LIKE ? OR u.email LIKE ? OR u.username LIKE ? OR v.title LIKE ? OR c.name LIKE ?)");
    params.push(term, term, term, term, term);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [rows, totals] = await Promise.all([
    query<RequestRow>(`${SELECT_REQUEST} ${whereSql} ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`, [
      ...params,
      f.limit,
      (f.page - 1) * f.limit,
    ]),
    query<RowDataPacket & { total: number }>(
      `SELECT COUNT(*) AS total FROM access_requests r
       JOIN users u ON u.id = r.user_id
       JOIN categories c ON c.id = r.category_id
       LEFT JOIN videos v ON v.id = r.video_id ${whereSql}`,
      params,
    ),
  ]);
  return { rows, total: Number(totals[0]?.total ?? 0) };
}

export async function findRequest(id: number, db?: PoolConnection) {
  return (await query<RequestRow>(`${SELECT_REQUEST} WHERE r.id = ? LIMIT 1${db ? " FOR UPDATE" : ""}`, [id], db))[0];
}

/** Number of requests per status (for the tab badges), optionally for one course. */
export async function countByStatus(categoryId?: number) {
  const rows = await query<RowDataPacket & { status: RequestStatus; n: number }>(
    `SELECT status, COUNT(*) AS n FROM access_requests ${categoryId ? "WHERE category_id = ?" : ""} GROUP BY status`,
    categoryId ? [categoryId] : [],
  );
  const out = { pending: 0, approved: 0, rejected: 0, all: 0 };
  for (const r of rows) {
    out[r.status] = Number(r.n);
    out.all += Number(r.n);
  }
  return out;
}

export async function countPending() {
  const rows = await query<RowDataPacket & { n: number }>(
    "SELECT COUNT(*) AS n FROM access_requests WHERE status = 'pending'",
  );
  return Number(rows[0]?.n ?? 0);
}

export async function markHandled(
  id: number,
  status: "approved" | "rejected",
  grantedScope: RequestScope | null,
  note: string | null,
  adminId: number,
  db: PoolConnection,
) {
  await execute(
    `UPDATE access_requests SET status = ?, granted_scope = ?, admin_note = ?, handled_by = ?, handled_at = UTC_TIMESTAMP()
     WHERE id = ?`,
    [status, grantedScope, note, adminId, id],
    db,
  );
}

/** Add (or extend) a single-video grant without touching the user's other access. */
export async function upsertVideoGrant(userId: number, videoId: number, expiresAt: Date | null, adminId: number, db: PoolConnection) {
  await execute(
    `INSERT INTO user_video_access (user_id, video_id, granted_by, expires_at) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at), granted_by = VALUES(granted_by), granted_at = UTC_TIMESTAMP()`,
    [userId, videoId, adminId, expiresAt],
    db,
  );
}

/** Add (or extend) a whole-course grant without touching the user's other access. */
export async function upsertCourseGrant(userId: number, categoryId: number, expiresAt: Date | null, adminId: number, db: PoolConnection) {
  await execute(
    `INSERT INTO user_category_access (user_id, category_id, granted_by, expires_at) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at), granted_by = VALUES(granted_by), granted_at = UTC_TIMESTAMP()`,
    [userId, categoryId, adminId, expiresAt],
    db,
  );
}
