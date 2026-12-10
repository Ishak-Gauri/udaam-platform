import type { CookieOptions, Response } from "express";
import { env, isProd } from "../config/env.js";

export const ACCESS_COOKIE = "udaan_at";
export const REFRESH_COOKIE = "udaan_rt";
/** Refresh cookie is only sent to the auth routes. */
const REFRESH_PATH = "/api/v1/auth";

const base: CookieOptions = {
  httpOnly: true, // not readable from browser JavaScript
  secure: isProd, // HTTPS only in production
  sameSite: "strict", // not sent on cross-site requests (CSRF protection)
};

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  res.cookie(ACCESS_COOKIE, accessToken, {
    ...base,
    path: "/",
    maxAge: env.ACCESS_TOKEN_TTL_MIN * 60 * 1000,
  });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...base,
    path: REFRESH_PATH,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...base, path: "/" });
  res.clearCookie(REFRESH_COOKIE, { ...base, path: REFRESH_PATH });
}

// ---- Member (website user) session ----
export const MEMBER_ACCESS_COOKIE = "udaan_mat";
export const MEMBER_REFRESH_COOKIE = "udaan_mrt";
const MEMBER_REFRESH_PATH = "/api/v1/member-auth";

export function setMemberCookies(res: Response, accessToken: string, refreshToken: string) {
  // Path "/" so the browser also sends it with <video> requests to /api/v1/media.
  res.cookie(MEMBER_ACCESS_COOKIE, accessToken, { ...base, path: "/", maxAge: env.ACCESS_TOKEN_TTL_MIN * 60 * 1000 });
  res.cookie(MEMBER_REFRESH_COOKIE, refreshToken, {
    ...base,
    path: MEMBER_REFRESH_PATH,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearMemberCookies(res: Response) {
  res.clearCookie(MEMBER_ACCESS_COOKIE, { ...base, path: "/" });
  res.clearCookie(MEMBER_REFRESH_COOKIE, { ...base, path: MEMBER_REFRESH_PATH });
}
