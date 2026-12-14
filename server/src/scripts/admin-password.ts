/**
 * Set a new password for the admin from the server terminal.
 * Use it when you can't log in and "Forgot password" email is not set up.
 *
 *   npm run admin:password
 *
 * Needs access to the server (and its .env), so only the server owner can use it.
 * Every logged-in admin session is logged out afterwards.
 */
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { pool, withTransaction } from "../config/db.js";
import { findAdminByLogin, listAdminsBrief, updatePasswordHash } from "../repositories/admin.repository.js";
import { writeAudit } from "../repositories/audit.repository.js";
import { revokeAllForAdmin } from "../repositories/token.repository.js";
import { hashPassword } from "../utils/crypto.js";
import { passwordRule } from "../validators/auth.validators.js";

const rl = createInterface({ input, output });

try {
  const admins = await listAdminsBrief();
  if (admins.length === 0) throw new Error("No admin account yet. Create it with: npm run create-admin");

  console.log("\nAdmin accounts:");
  for (const a of admins) console.log(`  ${a.username}  <${a.email}>  ${a.status}`);
  const fallback = admins.length === 1 ? admins[0]!.username : "";
  const login = ((await rl.question(`\nUsername or email${fallback ? ` [${fallback}]` : ""}: `)).trim() || fallback).toLowerCase();
  const admin = login ? await findAdminByLogin(login) : undefined;
  if (!admin) throw new Error("No admin with that username or email.");

  console.log("New password: at least 10 characters with upper case, lower case and a number.");
  console.log("(Note: the password is visible while you type in this terminal.)");
  const password = await rl.question("New password: ");
  const pw = passwordRule.safeParse(password);
  if (!pw.success) throw new Error(pw.error.issues.map((i) => i.message).join("; "));

  const hash = await hashPassword(password);
  await withTransaction(async (conn) => {
    await updatePasswordHash(admin.id, hash, conn);
    await revokeAllForAdmin(admin.id, conn);
  });
  await writeAudit({ adminId: admin.id, action: "auth.password_reset", details: { via: "terminal" } });
  console.log(`\n✓ Password changed for ${admin.username}. Log in at /admin/login.\n`);
} catch (err) {
  console.error(`\n✗ ${(err as Error).message}\n`);
  process.exitCode = 1;
} finally {
  rl.close();
  await pool.end();
}
