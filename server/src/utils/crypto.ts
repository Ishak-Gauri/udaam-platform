import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

const BCRYPT_ROUNDS = 12;

/** Opaque random token (sent to the client once, never stored raw). */
export function randomToken(bytes = 48): string {
  return randomBytes(bytes).toString("base64url");
}

/** SHA-256 hex digest — what we store for refresh/reset tokens. */
export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

/**
 * Verifies bcrypt hashes, including PHP's password_hash() format ($2y$),
 * so accounts imported from the PHP site keep working.
 */
export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  const normalized = hash.startsWith("$2y$") ? `$2b$${hash.slice(4)}` : hash;
  return bcrypt.compare(plain, normalized);
}

/** Old-site password formats we can still check (then upgrade to bcrypt). */
export const LEGACY_ALGOS = ["md5", "sha1", "sha256"] as const;
export type LegacyAlgo = (typeof LEGACY_ALGOS)[number];

/** Recognise how an old-site password column is stored. "plain" = not hashed at all. */
export function detectLegacyFormat(stored: string): "bcrypt" | LegacyAlgo | "plain" | "empty" {
  const v = stored.trim();
  if (!v) return "empty";
  if (/^\$2[aby]\$\d{2}\$.{53}$/.test(v)) return "bcrypt";
  if (/^[a-f0-9]{32}$/i.test(v)) return "md5";
  if (/^[a-f0-9]{40}$/i.test(v)) return "sha1";
  if (/^[a-f0-9]{64}$/i.test(v)) return "sha256";
  return "plain";
}

/** Constant-time check of a password against an old md5/sha1/sha256 hex hash. */
export function verifyLegacyPassword(plain: string, storedHex: string, algo: string): boolean {
  if (!(LEGACY_ALGOS as readonly string[]).includes(algo)) return false;
  const a = Buffer.from(createHash(algo).update(plain).digest("hex"));
  const b = Buffer.from(storedHex.trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * A real bcrypt hash of a random value, compared against when the username does
 * not exist so that "unknown user" and "wrong password" take the same time.
 */
let dummyHash: Promise<string> | undefined;
export function getDummyHash(): Promise<string> {
  dummyHash ??= bcrypt.hash(randomToken(16), BCRYPT_ROUNDS);
  return dummyHash;
}
