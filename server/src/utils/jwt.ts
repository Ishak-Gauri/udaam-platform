import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export interface AccessPayload {
  sub: string; // admin id
  role: string;
}

const ISSUER = "udaan-admin-api";

/** Role claim used in website-user (member) tokens. Admin tokens carry an admin role name. */
export const MEMBER_ROLE = "member";

export function signAccessToken(adminId: number, role: string): string {
  return jwt.sign({ role } satisfies Omit<AccessPayload, "sub">, env.JWT_ACCESS_SECRET, {
    subject: String(adminId),
    issuer: ISSUER,
    expiresIn: env.ACCESS_TOKEN_TTL_MIN * 60,
    algorithm: "HS256",
  });
}

/** Returns the payload, or null if the token is missing, invalid or expired. */
export function verifyAccessToken(token: string): AccessPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      issuer: ISSUER,
      algorithms: ["HS256"],
    });
    if (typeof decoded === "string" || !decoded.sub || typeof decoded.role !== "string") return null;
    return { sub: decoded.sub, role: decoded.role };
  } catch {
    return null;
  }
}
