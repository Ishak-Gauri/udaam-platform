import type { NextFunction, Request, Response } from "express";
import { MEMBER_ACCESS_COOKIE } from "../utils/cookies.js";
import { AppError } from "../utils/http.js";
import { MEMBER_ROLE, verifyAccessToken } from "../utils/jwt.js";

declare module "express-serve-static-core" {
  interface Request {
    memberId?: number;
  }
}

/** Member id from the member access cookie, or null. Never throws. */
export function readMemberId(req: Request): number | null {
  const token: unknown = req.cookies?.[MEMBER_ACCESS_COOKIE];
  const payload = typeof token === "string" ? verifyAccessToken(token) : null;
  if (!payload || payload.role !== MEMBER_ROLE) return null;
  const id = Number(payload.sub);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function requireMember(req: Request, _res: Response, next: NextFunction) {
  const id = readMemberId(req);
  if (!id) throw AppError.unauthorized("Please log in");
  req.memberId = id;
  next();
}
