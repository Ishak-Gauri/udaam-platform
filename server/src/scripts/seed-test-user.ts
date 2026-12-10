/**
 * Creates (or resets) a website test user with access to the Education course.
 *
 *   npx tsx --env-file=.env src/scripts/seed-test-user.ts
 *
 * Login at http://localhost:3000/login with:
 *   username: testuser   (or email test@udaan.com)
 *   password: Test@12345
 *
 * Safe to run again: it resets the password, status and course access of the same user.
 */
import type { RowDataPacket } from "mysql2/promise";
import { pool, query, withTransaction } from "../config/db.js";
import {
  insertMember,
  replaceAccess,
  revokeAllMemberTokens,
  updateMember,
  updateMemberPassword,
} from "../repositories/member.repository.js";
import { hashPassword } from "../utils/crypto.js";

const USER = {
  name: "Test User",
  username: "testuser",
  email: "test@udaan.com",
  phone: null,
  password: "Test@12345",
  courseSlug: "education",
};

try {
  // Tables from database/004_users_access.sql must exist.
  const tables = await query<RowDataPacket & { name: string }>(
    "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('users','user_category_access')",
  );
  if (tables.length < 2) {
    throw new Error("Table 'users' is missing. Import database/004_users_access.sql first.");
  }

  const [course] = await query<RowDataPacket & { id: number; name: string }>(
    "SELECT id, name FROM categories WHERE slug = ? LIMIT 1",
    [USER.courseSlug],
  );
  if (!course) throw new Error(`Course "${USER.courseSlug}" not found. Import database/002_seed.sql first.`);

  // Grants are recorded as given by the first admin, if there is one.
  const [admin] = await query<RowDataPacket & { id: number }>("SELECT id FROM admins ORDER BY id LIMIT 1");
  if (!admin) throw new Error("No admin found. Run `npm run create-admin` first.");

  const passwordHash = await hashPassword(USER.password);

  const [existing] = await query<RowDataPacket & { id: number }>(
    "SELECT id FROM users WHERE username = ? OR email = ? LIMIT 1",
    [USER.username, USER.email],
  );

  const userId = await withTransaction(async (conn) => {
    let id: number;
    if (existing) {
      id = existing.id;
      await updateMember(id, { ...USER, status: "active" }, conn);
      await updateMemberPassword(id, passwordHash, conn);
      await revokeAllMemberTokens(id, conn);
    } else {
      id = await insertMember({ ...USER, passwordHash, createdBy: admin.id }, conn);
    }
    await replaceAccess(id, [{ categoryId: course.id, expiresAt: null }], admin.id, conn);
    return id;
  });

  console.log(`
✓ Test user ${existing ? "reset" : "created"} (id ${userId})

  Login page : http://localhost:3000/login
  Username   : ${USER.username}   (or ${USER.email})
  Password   : ${USER.password}
  Access     : ${course.name} course
`);
} catch (err) {
  console.error(`\n✗ ${(err as Error).message}\n`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
