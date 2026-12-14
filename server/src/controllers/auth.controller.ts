import type { Request, Response } from "express";
import * as auth from "../services/auth.service.js";
import { ACCESS_COOKIE, REFRESH_COOKIE, clearAuthCookies, setAuthCookies } from "../utils/cookies.js";
import { AppError, ok } from "../utils/http.js";
import { MEMBER_ROLE, verifyAccessToken } from "../utils/jwt.js";
import {
  changePasswordSchema,
  profileSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
} from "../validators/auth.validators.js";

function ctx(req: Request): auth.RequestContext {
  return { ip: req.ip, userAgent: req.get("user-agent") };
}

function cookie(req: Request, name: string): string | undefined {
  const value: unknown = req.cookies?.[name];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export async function login(req: Request, res: Response) {
  const { username, password } = loginSchema.parse(req.body);
  const result = await auth.login(username, password, ctx(req));
  setAuthCookies(res, result.accessToken, result.refreshToken);
  return ok(res, { admin: result.admin });
}

export async function refresh(req: Request, res: Response) {
  const raw = cookie(req, REFRESH_COOKIE);
  if (!raw) throw AppError.unauthorized("No session");
  try {
    const result = await auth.refresh(raw, ctx(req));
    setAuthCookies(res, result.accessToken, result.refreshToken);
    return ok(res, { admin: result.admin });
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
}

export async function logout(req: Request, res: Response) {
  // Works even with an expired access token, so the user can always log out.
  const access = cookie(req, ACCESS_COOKIE);
  const payload = access ? verifyAccessToken(access) : null;
  const adminId = payload && payload.role !== MEMBER_ROLE ? Number(payload.sub) || null : null;
  await auth.logout(cookie(req, REFRESH_COOKIE), adminId, ctx(req));
  clearAuthCookies(res);
  return ok(res, { loggedOut: true });
}

export async function me(req: Request, res: Response) {
  const admin = await auth.getCurrentAdmin(req.admin!.id);
  return ok(res, { admin });
}

export async function forgotPassword(req: Request, res: Response) {
  const { email } = forgotPasswordSchema.parse(req.body);
  await auth.forgotPassword(email, ctx(req));
  return ok(res, { message: "If an account exists for that email, a reset link has been sent." });
}

export async function changePassword(req: Request, res: Response) {
  const { currentPassword, password } = changePasswordSchema.parse(req.body);
  await auth.changePassword(req.admin!.id, currentPassword, password, ctx(req));
  clearAuthCookies(res); // every session is logged out; log in again with the new password
  return ok(res, { message: "Password changed. Please log in again." });
}

/** PUT /auth/profile — the logged-in admin edits their name, username and email. */
export async function updateProfile(req: Request, res: Response) {
  const body = profileSchema.parse(req.body);
  return ok(res, { admin: await auth.updateProfile(req.admin!.id, body, ctx(req)) });
}

export async function resetPassword(req: Request, res: Response) {
  const { token, password } = resetPasswordSchema.parse(req.body);
  await auth.resetPassword(token, password, ctx(req));
  return ok(res, { message: "Password updated. Please log in with your new password." });
}
