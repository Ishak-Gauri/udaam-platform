/**
 * Create THE admin account from the terminal (the panel has one admin; everyone else is a member).
 *
 *   npm run create-admin
 *
 * Asks for name, username, email and password. Stops if an active admin already exists —
 * to change that admin's password use `npm run admin:password`.
 * The password is hashed with bcrypt; it is never printed or stored in plain text.
 */
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { pool } from "../config/db.js";
import { countActiveAdmins, findAdminByLogin, findRoleIdByName, insertAdmin } from "../repositories/admin.repository.js";
import { hashPassword } from "../utils/crypto.js";
import { passwordRule } from "../validators/auth.validators.js";

const rl = createInterface({ input, output });

async function ask(question: string, fallback?: string): Promise<string> {
  const answer = (await rl.question(fallback ? `${question} [${fallback}]: ` : `${question}: `)).trim();
  return answer || fallback || "";
}

try {
  const existing = await countActiveAdmins();
  if (existing > 0) {
    throw new Error(
      `An admin account already exists (${existing}). The panel has one admin only.\n` +
        "  Forgot its password?  npm run admin:password",
    );
  }

  console.log("\nCreate the Udaan admin account\n");
  const name = await ask("Full name");
  const username = (await ask("Username")).toLowerCase();
  const email = (await ask("Email")).toLowerCase();
  console.log("Password: at least 10 characters with upper case, lower case and a number.");
  console.log("(Note: the password is visible while you type in this terminal.)");
  const password = await ask("Password");

  if (!name || !username || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Name, username and a valid email are required.");
  }
  const pw = passwordRule.safeParse(password);
  if (!pw.success) throw new Error(pw.error.issues.map((i) => i.message).join("; "));

  const roleId = await findRoleIdByName("admin");
  if (!roleId) throw new Error('Role "admin" not found. Run: npx tsx --env-file=.env src/scripts/migrate.ts');

  if ((await findAdminByLogin(username)) || (await findAdminByLogin(email))) {
    throw new Error("An admin with this username or email already exists.");
  }

  const id = await insertAdmin({ name, username, email, passwordHash: await hashPassword(password), roleId });
  console.log(`\n✓ Admin created (id ${id}). Log in at /admin/login as "${username}".\n`);
} catch (err) {
  console.error(`\n✗ ${(err as Error).message}\n`);
  process.exitCode = 1;
} finally {
  rl.close();
  await pool.end();
}
