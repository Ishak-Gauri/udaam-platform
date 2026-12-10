import type { Request, Response } from "express";
import * as memberAuth from "../services/member-auth.service.js";
import * as requests from "../services/requests.service.js";
import { createRequestSchema } from "../validators/admin.validators.js";
import {
  MEMBER_REFRESH_COOKIE,
  clearMemberCookies,
  setMemberCookies,
} from "../utils/cookies.js";
import { AppError, ok } from "../utils/http.js";
import { loginSchema } from "../validators/auth.validators.js";

const ctx = (req: Request) => ({ ip: req.ip, userAgent: req.get("user-agent") });

function refreshCookie(req: Request) {
  const v: unknown = req.cookies?.[MEMBER_REFRESH_COOKIE];
  return typeof v === "string" && v ? v : undefined;
}

export async function login(req: Request, res: Response) {
  const { username, password } = loginSchema.parse(req.body);
  const r = await memberAuth.login(username, password, ctx(req));
  setMemberCookies(res, r.accessToken, r.refreshToken);
  return ok(res, { user: r.user });
}

export async function refresh(req: Request, res: Response) {
  const raw = refreshCookie(req);
  if (!raw) throw AppError.unauthorized("No session");
  try {
    const r = await memberAuth.refresh(raw, ctx(req));
    setMemberCookies(res, r.accessToken, r.refreshToken);
    return ok(res, { user: r.user });
  } catch (err) {
    clearMemberCookies(res);
    throw err;
  }
}

export async function logout(req: Request, res: Response) {
  await memberAuth.logout(refreshCookie(req));
  clearMemberCookies(res);
  return ok(res, { loggedOut: true });
}

export async function me(req: Request, res: Response) {
  return ok(res, { user: await memberAuth.me(req.memberId!) });
}

// ---- Access requests from website users ----
export async function createAccessRequest(req: Request, res: Response) {
  const body = createRequestSchema.parse(req.body);
  return ok(res, await requests.createRequest(req.memberId!, body), 201);
}

export async function myAccessRequests(req: Request, res: Response) {
  return ok(res, await requests.myRequests(req.memberId!));
}
