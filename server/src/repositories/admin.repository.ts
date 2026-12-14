import type { RowDataPacket } from "mysql2/promise";
import { execute, query } from "../config/db.js";

export interface AdminRow extends RowDataPacket {
  id: number;
  name: string;
  username: string;
  email: string;
  password_hash: string;
  role_id: number;
  role_name: string;
  status: "active" | "inactive";
  last_login_at: Date | null;
  created_at: Date;
}

const SELECT_ADMIN = `
  SELECT a.id, a.name, a.username, a.email, a.password_hash, a.role_id, r.name AS role_name,
         a.status, a.last_login_at, a.created_at
  FROM admins a
  JOIN roles r ON r.id = a.role_id`;

export async function findAdminById(id: number): Promise<AdminRow | undefined> {
  const rows = await query<AdminRow>(`${SELECT_ADMIN} WHERE a.id = ? LIMIT 1`, [id]);
  return rows[0];
}

/** Login accepts either the username or the email address. */
export async function findAdminByLogin(login: string): Promise<AdminRow | undefined> {
  const rows = await query<AdminRow>(
    `${SELECT_ADMIN} WHERE a.username = ? OR a.email = ? LIMIT 1`,
    [login, login],
  );
  return rows[0];
}

export async function findAdminByEmail(email: string): Promise<AdminRow | undefined> {
  const rows = await query<AdminRow>(`${SELECT_ADMIN} WHERE a.email = ? LIMIT 1`, [email]);
  return rows[0];
}

export async function touchLastLogin(id: number): Promise<void> {
  await execute("UPDATE admins SET last_login_at = UTC_TIMESTAMP() WHERE id = ?", [id]);
}

export async function updatePasswordHash(id: number, hash: string, db?: Parameters<typeof execute>[2]) {
  await execute("UPDATE admins SET password_hash = ? WHERE id = ?", [hash, id], db);
}

/** Is this username/email used by another admin? */
export async function adminLoginTaken(username: string, email: string, exceptId: number) {
  const rows = await query<RowDataPacket & { username: string; email: string }>(
    "SELECT username, email FROM admins WHERE (username = ? OR email = ?) AND id <> ?",
    [username, email, exceptId],
  );
  return { username: rows.some((r) => r.username === username), email: rows.some((r) => r.email === email) };
}

export async function updateAdminProfile(id: number, p: { name: string; username: string; email: string }) {
  await execute("UPDATE admins SET name = ?, username = ?, email = ? WHERE id = ?", [p.name, p.username, p.email, id]);
}

export async function countActiveAdmins(): Promise<number> {
  const rows = await query<RowDataPacket & { c: number }>("SELECT COUNT(*) AS c FROM admins WHERE status = 'active'");
  return Number(rows[0]?.c ?? 0);
}

export async function listAdminsBrief() {
  return query<RowDataPacket & { id: number; username: string; email: string; status: string }>(
    "SELECT id, username, email, status FROM admins ORDER BY id",
  );
}

export async function findRoleIdByName(name: string): Promise<number | undefined> {
  const rows = await query<RowDataPacket & { id: number }>("SELECT id FROM roles WHERE name = ? LIMIT 1", [name]);
  return rows[0]?.id;
}

export async function insertAdmin(input: {
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  roleId: number;
}): Promise<number> {
  const result = await execute(
    "INSERT INTO admins (name, username, email, password_hash, role_id) VALUES (?, ?, ?, ?, ?)",
    [input.name, input.username, input.email, input.passwordHash, input.roleId],
  );
  return result.insertId;
}

/** Shape returned to the client — never includes the password hash. */
export function toPublicAdmin(a: AdminRow) {
  return {
    id: a.id,
    name: a.name,
    username: a.username,
    email: a.email,
    role: a.role_name,
    status: a.status,
    lastLoginAt: a.last_login_at,
  };
}
