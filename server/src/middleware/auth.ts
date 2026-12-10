import type { NextFunction, Request, Response } from "express";
import { findAdminById } from "../repositories/admin.repository.js";
import { ACCESS_COOKIE } from "../utils/cookies.js";
import { AppError } from "../utils/http.js";
import { MEMBER_ROLE, verifyAccessToken } from "../utils/jwt.js";

export type Role = "super_admin" | "admin" | "editor";

export interface AuthAdmin {
  id: number;
  role: Role;
}

declare module "express-serve-static-core" {
  interface Request {
    admin?: AuthAdmin;
  }
}

/**
 * Requires a valid access cookie AND an active admin account in the database.
 * Checking the DB on each request means deactivating an admin takes effect
 * immediately instead of when the token expires.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token: unknown = req.cookies?.[ACCESS_COOKIE];
  const payload = typeof token === "string" ? verifyAccessToken(token) : null;
  // Member tokens are signed with the same key, so reject them explicitly here.
  if (!payload || payload.role === MEMBER_ROLE) throw AppError.unauthorized();

  const admin = await findAdminById(Number(payload.sub));
  if (!admin || admin.status !== "active" || admin.role_name !== payload.role) throw AppError.unauthorized();

  req.admin = { id: admin.id, role: admin.role_name as Role };
  next();
}

/** Allow only the listed roles. Use after requireAuth. */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.admin) throw AppError.unauthorized();
    if (!roles.includes(req.admin.role)) throw AppError.forbidden();
    next();
  };
}

/**
 * Reads the admin session if present, without failing. Used by the media route,
 * where either an admin or a member with course access may watch a video.
 */
export async function readAdmin(req: Request): Promise<AuthAdmin | null> {
  const token: unknown = req.cookies?.[ACCESS_COOKIE];
  const payload = typeof token === "string" ? verifyAccessToken(token) : null;
  if (!payload || payload.role === MEMBER_ROLE) return null;
  const admin = await findAdminById(Number(payload.sub));
  if (!admin || admin.status !== "active" || admin.role_name !== payload.role) return null;
  return { id: admin.id, role: admin.role_name as Role };
}
