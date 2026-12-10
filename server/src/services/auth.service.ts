import { withTransaction } from "../config/db.js";
import { env, isProd } from "../config/env.js";
import {
  findAdminByEmail,
  findAdminById,
  findAdminByLogin,
  toPublicAdmin,
  touchLastLogin,
  updatePasswordHash,
} from "../repositories/admin.repository.js";
import { writeAudit } from "../repositories/audit.repository.js";
import {
  findRefreshToken,
  findResetToken,
  insertRefreshToken,
  insertResetToken,
  markResetTokenUsed,
  revokeAllForAdmin,
  revokeRefreshToken,
  revokeRefreshTokenByHash,
} from "../repositories/token.repository.js";
import { getDummyHash, hashPassword, randomToken, sha256, verifyPassword } from "../utils/crypto.js";
import { AppError } from "../utils/http.js";
import { signAccessToken } from "../utils/jwt.js";
import { logger } from "../utils/logger.js";

export interface RequestContext {
  ip?: string;
  userAgent?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function refreshExpiry() {
  return new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * DAY_MS);
}

export async function login(username: string, password: string, ctx: RequestContext) {
  const admin = await findAdminByLogin(username);

  // Always run bcrypt so response time does not reveal whether the user exists.
  const valid = await verifyPassword(password, admin?.password_hash ?? (await getDummyHash()));

  if (!admin || !valid) {
    await writeAudit({ adminId: admin?.id ?? null, action: "auth.login_failed", ip: ctx.ip });
    throw AppError.unauthorized("Incorrect username or password");
  }
  if (admin.status !== "active") {
    throw AppError.forbidden("This account is disabled. Contact a super admin.");
  }

  const accessToken = signAccessToken(admin.id, admin.role_name);
  const refreshToken = randomToken();
  await insertRefreshToken({
    adminId: admin.id,
    tokenHash: sha256(refreshToken),
    expiresAt: refreshExpiry(),
    userAgent: ctx.userAgent,
    ip: ctx.ip,
  });
  await touchLastLogin(admin.id);
  await writeAudit({ adminId: admin.id, action: "auth.login", ip: ctx.ip });

  return { accessToken, refreshToken, admin: toPublicAdmin(admin) };
}

/**
 * Rotates the refresh token: the old one is revoked and a new pair is issued.
 * If a revoked token is presented again, someone may have stolen it, so every
 * session for that admin is revoked.
 */
export async function refresh(rawToken: string, ctx: RequestContext) {
  const tokenHash = sha256(rawToken);

  const result = await withTransaction(async (conn) => {
    const stored = await findRefreshToken(tokenHash, conn);
    if (!stored) return { kind: "invalid" as const };

    if (stored.revoked_at) {
      await revokeAllForAdmin(stored.admin_id, conn);
      return { kind: "reused" as const, adminId: stored.admin_id };
    }
    if (stored.expires_at.getTime() <= Date.now()) return { kind: "invalid" as const };

    const admin = await findAdminById(stored.admin_id);
    if (!admin || admin.status !== "active") return { kind: "invalid" as const };

    const newRefresh = randomToken();
    await revokeRefreshToken(stored.id, conn);
    await insertRefreshToken(
      {
        adminId: admin.id,
        tokenHash: sha256(newRefresh),
        expiresAt: refreshExpiry(),
        userAgent: ctx.userAgent,
        ip: ctx.ip,
      },
      conn,
    );
    return {
      kind: "ok" as const,
      accessToken: signAccessToken(admin.id, admin.role_name),
      refreshToken: newRefresh,
      admin: toPublicAdmin(admin),
    };
  });

  if (result.kind === "reused") {
    logger.warn("Refresh token reuse detected; all sessions revoked", { adminId: result.adminId });
    await writeAudit({ adminId: result.adminId, action: "auth.refresh_reuse", ip: ctx.ip });
  }
  if (result.kind !== "ok") throw AppError.unauthorized("Session expired. Please log in again.");
  return result;
}

export async function logout(rawToken: string | undefined, adminId: number | null, ctx: RequestContext) {
  if (rawToken) await revokeRefreshTokenByHash(sha256(rawToken));
  if (adminId) await writeAudit({ adminId, action: "auth.logout", ip: ctx.ip });
}

export async function getCurrentAdmin(adminId: number) {
  const admin = await findAdminById(adminId);
  if (!admin || admin.status !== "active") throw AppError.unauthorized();
  return toPublicAdmin(admin);
}

/** Always resolves the same way so the response does not reveal which emails exist. */
export async function forgotPassword(email: string, ctx: RequestContext) {
  const admin = await findAdminByEmail(email);
  if (!admin || admin.status !== "active") return;

  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + env.PASSWORD_RESET_TTL_MIN * 60 * 1000);
  await insertResetToken(admin.id, sha256(token), expiresAt);
  await writeAudit({ adminId: admin.id, action: "auth.password_reset_requested", ip: ctx.ip });

  const link = `${env.CLIENT_ORIGIN}/reset-password?token=${encodeURIComponent(token)}`;
  if (isProd) {
    // TODO: send `link` by email once SMTP details are available.
    logger.warn("Password reset requested but email sending is not configured", { adminId: admin.id });
  } else {
    // Development only: print the link so the flow can be tested without email.
    console.info(`\n[dev] Password reset link for ${admin.email}:\n${link}\n`);
  }
}

export async function resetPassword(rawToken: string, newPassword: string, ctx: RequestContext) {
  const tokenHash = sha256(rawToken);
  const newHash = await hashPassword(newPassword);

  const adminId = await withTransaction(async (conn) => {
    const stored = await findResetToken(tokenHash, conn);
    if (!stored || stored.used_at || stored.expires_at.getTime() <= Date.now()) {
      throw AppError.badRequest("This reset link is invalid or has expired. Request a new one.");
    }
    await updatePasswordHash(stored.admin_id, newHash, conn);
    await markResetTokenUsed(stored.id, conn);
    await revokeAllForAdmin(stored.admin_id, conn); // log out everywhere
    return stored.admin_id;
  });

  await writeAudit({ adminId, action: "auth.password_reset", ip: ctx.ip });
}
