import type { NextFunction, Request, Response } from "express";
import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";
import { AppError } from "../utils/http.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF guard for cookie-based auth (works together with SameSite=Strict cookies):
 * browsers always send an Origin header on state-changing cross-origin requests,
 * so any write coming from a site not listed in CLIENT_ORIGIN is rejected.
 * Requests with no Origin (Postman, curl, server-to-server) are allowed.
 */
export function originGuard(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get("origin");
  if (origin && !env.CLIENT_ORIGINS.includes(origin)) {
    throw AppError.forbidden("Request origin not allowed");
  }
  next();
}

/** Slows down password guessing: 10 attempts per 15 minutes per IP. */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { success: false, error: { code: "TOO_MANY_REQUESTS", message: "Too many login attempts. Try again later." } },
});

/** For forgot/reset password and refresh. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, error: { code: "TOO_MANY_REQUESTS", message: "Too many requests. Try again later." } },
});

/**
 * Public catalogue (GET /master, /categories, /videos, thumbnails) may be read by any website,
 * also from the browser. No cookies are involved, so this is safe. Sites listed in CLIENT_ORIGIN
 * keep their normal credentialed CORS headers.
 */
export function publicRead(req: Request, res: Response, next: NextFunction) {
  const origin = req.get("origin");
  if (req.method === "GET" && origin && !env.CLIENT_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }
  next();
}
