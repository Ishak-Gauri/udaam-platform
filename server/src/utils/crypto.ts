import { createHash, randomBytes } from "node:crypto";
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

/**
 * A real bcrypt hash of a random value, compared against when the username does
 * not exist so that "unknown user" and "wrong password" take the same time.
 */
let dummyHash: Promise<string> | undefined;
export function getDummyHash(): Promise<string> {
  dummyHash ??= bcrypt.hash(randomToken(16), BCRYPT_ROUNDS);
  return dummyHash;
}
