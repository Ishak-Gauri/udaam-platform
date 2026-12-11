import { withTransaction } from "../config/db.js";
import { env } from "../config/env.js";
import {
  findMemberById,
  findMemberByLogin,
  findMembersByLegacyUsername,
  findMemberToken,
  insertMemberToken,
  listAccessFor,
  listVideoAccessFor,
  revokeAllMemberTokens,
  revokeMemberToken,
  revokeMemberTokenByHash,
  toPublicMember,
  touchMemberLogin,
  updateMemberPassword,
} from "../repositories/member.repository.js";
import { getDummyHash, hashPassword, randomToken, sha256, verifyLegacyPassword, verifyPassword } from "../utils/crypto.js";
import { AppError } from "../utils/http.js";
import { MEMBER_ROLE, signAccessToken } from "../utils/jwt.js";
import { logger } from "../utils/logger.js";
import type { RequestContext } from "./auth.service.js";


const expiry = () => new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

async function profile(userId: number) {
  const m = await findMemberById(userId);
  if (!m) return null;
  const [access, videoAccess] = await Promise.all([listAccessFor([userId]), listVideoAccessFor([userId])]);
  return toPublicMember(m, access, videoAccess);
}

type Member = NonNullable<Awaited<ReturnType<typeof findMemberByLogin>>>;

/** Checks a password; for imported users the old-site hash is checked once, then replaced by bcrypt. */
async function passwordMatches(m: Member, password: string) {
  if (m.legacy_password && m.legacy_password_algo) {
    const ok = verifyLegacyPassword(password, m.legacy_password, m.legacy_password_algo);
    if (ok) await updateMemberPassword(m.id, await hashPassword(password));
    return ok;
  }
  return verifyPassword(password, m.password_hash);
}

export async function login(username: string, password: string, ctx: RequestContext) {
  const login = username.trim();
  let m: Member | undefined = await findMemberByLogin(login.toLowerCase());
  let valid = false;
  if (m) {
    valid = await passwordMatches(m, password);
  } else {
    // Not a user ID/email: try the old site's username (several people may share one).
    for (const candidate of await findMembersByLegacyUsername(login)) {
      if (await passwordMatches(candidate, password)) {
        m = candidate;
        valid = true;
        break;
      }
    }
    if (!valid) await verifyPassword(password, await getDummyHash()); // same timing as a wrong password
  }
  if (!m || !valid) throw AppError.unauthorized("Incorrect username or password");
  if (m.status !== "active") throw AppError.forbidden("Your account is inactive. Please contact Udaan.");

  const refreshToken = randomToken();
  await insertMemberToken({ userId: m.id, tokenHash: sha256(refreshToken), expiresAt: expiry(), ...ctx });
  await touchMemberLogin(m.id);
  return {
    accessToken: signAccessToken(m.id, MEMBER_ROLE),
    refreshToken,
    user: await profile(m.id),
  };
}

export async function refresh(raw: string, ctx: RequestContext) {
  const result = await withTransaction(async (conn) => {
    const t = await findMemberToken(sha256(raw), conn);
    if (!t) return null;
    if (t.revoked_at) {
      await revokeAllMemberTokens(t.user_id, conn);
      logger.warn("Member refresh token reuse detected", { userId: t.user_id });
      return null;
    }
    if (t.expires_at.getTime() <= Date.now()) return null;
    const m = await findMemberById(t.user_id);
    if (!m || m.status !== "active") return null;

    const next = randomToken();
    await revokeMemberToken(t.id, conn);
    await insertMemberToken({ userId: m.id, tokenHash: sha256(next), expiresAt: expiry(), ...ctx }, conn);
    return { userId: m.id, refreshToken: next };
  });
  if (!result) throw AppError.unauthorized("Session expired. Please log in again.");
  return {
    accessToken: signAccessToken(result.userId, MEMBER_ROLE),
    refreshToken: result.refreshToken,
    user: await profile(result.userId),
  };
}

export async function logout(raw: string | undefined) {
  if (raw) await revokeMemberTokenByHash(sha256(raw));
}

export async function me(userId: number) {
  const p = await profile(userId);
  if (!p || p.status !== "active") throw AppError.unauthorized();
  return p;
}
