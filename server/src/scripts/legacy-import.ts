/**
 * Bring members and packages from the OLD site's database (udaan_udaan) into Udaan admin.
 *
 *   npm run legacy -- inspect                          read-only report, copies nothing
 *   npm run legacy -- check-login <id/email> <pass>    test one old login against the old database
 *   npm run legacy -- import --dry-run                 show what an import would do, writes nothing
 *   npm run legacy -- import                           copy members → users, packages → courses,
 *                                                      subscriptions → course access
 *
 * Options
 *   --legacy-db=udaan_udaan     name of the old database (default udaan_udaan)
 *   --active-status=0           members.member_login_status value that means "can log in" (default 0)
 *   --courses=no                only import users, skip packages/subscriptions
 *   --only-active-packages      only subscriptions with package_status = 1
 *
 * What is copied: name, user ID (becomes the username), old username (also works for login, needs 009), email, phone, status, password, sign-up date,
 * and which package each member bought. Bank, KYC, Aadhaar/PAN, wallet and downline data is NOT copied.
 *
 * Passwords
 *   bcrypt ($2y$…)            copied as is, works straight away
 *   md5 / sha1 / sha256       kept as "legacy" hash; checked once at the member's first login,
 *                             then replaced by bcrypt and the old hash is deleted
 *   plain text                never stored as is: saved as a sha256 legacy hash, upgraded at first login
 *   empty                     user can't log in until an admin sets a password
 *
 * Safe to run again: existing imported users are updated (matched by old user ID), never duplicated.
 * Real users/courses you created in the admin panel are never changed.
 * Needs database/008_legacy_import.sql to be run first.
 */
import { createHash, randomBytes } from "node:crypto";
import mysql, { type Pool, type ResultSetHeader, type RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { dbSslOption, env } from "../config/env.js";
import { detectLegacyFormat, verifyLegacyPassword, verifyPassword } from "../utils/crypto.js";

// ------------------------------------------------------------------ options
const [command = "inspect", ...rest] = process.argv.slice(2);
// Options work with or without leading dashes (npm 12 can swallow "--flags"):
//   --dry-run  dry-run  dry-run=true    --courses=no  courses=no
const OPTION_NAMES = new Set(["dry-run", "courses", "legacy-db", "active-status", "only-active-packages"]);
const isOption = (a: string) => a.startsWith("--") || a.includes("=") || OPTION_NAMES.has(a);
const flags = Object.fromEntries(
  rest.filter(isOption).map((a) => {
    const [k = "", v] = a.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  }),
) as Record<string, string>;
const unknown = Object.keys(flags).filter((k) => !OPTION_NAMES.has(k));
if (unknown.length) {
  console.error(`✗ Unknown option(s): ${unknown.join(", ")}. Known: ${[...OPTION_NAMES].join(", ")}`);
  process.exit(1);
}
const positional = rest.filter((a) => !isOption(a));

const LEGACY_DB = flags["legacy-db"] ?? process.env.LEGACY_DB_NAME ?? "udaan_udaan";
// On the old site 0 = normal account, 1 = blocked (checked on the real data: 2,044 of 2,064 were 0).
const ACTIVE_STATUS = flags["active-status"] ?? "0";
const WITH_COURSES = flags.courses !== "no";
const ONLY_ACTIVE_PACKAGES = flags["only-active-packages"] === "true";
const DRY_RUN = flags["dry-run"] === "true";
const PLACEHOLDER_DOMAIN = "legacy.udaan.local";
const COLORS = ["#2563EB", "#059669", "#D97706", "#7C3AED", "#DB2777", "#0891B2", "#DC2626", "#4F46E5", "#65A30D", "#C5A457"];

if (!/^[A-Za-z0-9_]+$/.test(LEGACY_DB)) {
  console.error("Invalid --legacy-db name.");
  process.exit(1);
}

const legacy: Pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: process.env.LEGACY_DB_USER || env.DB_USER,
  password: process.env.LEGACY_DB_PASSWORD ?? env.DB_PASSWORD,
  database: LEGACY_DB,
  ssl: dbSslOption(),
  charset: "utf8mb4_unicode_ci",
  dateStrings: true, // old dumps contain 0000-00-00 dates
  connectionLimit: 2,
});

// ------------------------------------------------------------------ helpers
type Row = RowDataPacket & Record<string, unknown>;
const L = async (sql: string, params: unknown[] = []) => (await legacy.query<Row[]>(sql, params))[0];
const N = async (sql: string, params: unknown[] = []) => (await pool.query<Row[]>(sql, params))[0];
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const n = (v: number) => v.toLocaleString("en-IN");
const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 120);
const validDate = (v: unknown) => {
  const s = str(v);
  return s && !s.startsWith("0000") ? s : null;
};
const isEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) && s.length <= 190;
const section = (title: string) => console.log(`\n=== ${title} ${"=".repeat(Math.max(0, 60 - title.length))}`);

async function hasMigration() {
  const rows = await N(
    `SELECT COUNT(*) AS c FROM information_schema.columns
     WHERE table_schema = DATABASE() AND ((table_name = 'users' AND column_name IN ('legacy_user_id','legacy_password','legacy_password_algo'))
       OR (table_name = 'categories' AND column_name = 'legacy_package_id'))`,
  );
  return Number(rows[0]?.c) === 4;
}

// ------------------------------------------------------------------ inspect
async function inspect() {
  section(`Old database: ${LEGACY_DB}`);
  const members = await L("SELECT member_user_id, member_username, member_email, member_password, member_login_status FROM members");
  console.log(`Members: ${n(members.length)}`);

  const formats: Record<string, number> = {};
  for (const m of members) {
    const f = detectLegacyFormat(str(m.member_password));
    formats[f] = (formats[f] ?? 0) + 1;
  }
  console.log("Password storage (values are never printed):");
  for (const [f, c] of Object.entries(formats)) console.log(`  ${f.padEnd(8)} ${n(c)}`);

  const statuses: Record<string, number> = {};
  for (const m of members) statuses[str(m.member_login_status) || "(empty)"] = (statuses[str(m.member_login_status) || "(empty)"] ?? 0) + 1;
  console.log(`member_login_status values (now treating "${ACTIVE_STATUS}" as active):`);
  for (const [s, c] of Object.entries(statuses)) console.log(`  ${s.padEnd(8)} ${n(c)}`);

  const emails = new Map<string, number>();
  let badEmail = 0;
  for (const m of members) {
    const e = str(m.member_email).toLowerCase();
    if (!isEmail(e)) badEmail++;
    else emails.set(e, (emails.get(e) ?? 0) + 1);
  }
  const dupEmail = [...emails.values()].filter((c) => c > 1).reduce((a, c) => a + c - 1, 0);
  const ids = new Map<string, number>();
  for (const m of members) ids.set(str(m.member_user_id).toLowerCase(), (ids.get(str(m.member_user_id).toLowerCase()) ?? 0) + 1);
  console.log(`Missing/invalid email: ${n(badEmail)} · duplicate emails: ${n(dupEmail)} (these get ${"<id>@" + PLACEHOLDER_DOMAIN})`);
  console.log(`Empty user ID: ${n(ids.get("") ?? 0)} · duplicate user IDs: ${n([...ids.entries()].filter(([k, c]) => k && c > 1).length)}`);
  console.log("Example logins (user ID / username):");
  for (const m of members.slice(0, 3)) console.log(`  ${str(m.member_user_id)}  /  ${str(m.member_username)}`);

  section("Packages → courses");
  const pk = await L(
    `SELECT p.id, p.package_name, p.package_expiry_days, COUNT(s.id) AS subs
     FROM investment_packages p LEFT JOIN investment_subscription_table s ON s.member_package_id = p.id
     GROUP BY p.id ORDER BY p.id`,
  );
  for (const p of pk) console.log(`  #${str(p.id).padEnd(4)} ${str(p.package_name).padEnd(30)} ${n(Number(p.subs))} subscriptions`);

  section("Subscriptions → course access");
  const tx = await L("SELECT transaction_status AS s, COUNT(*) AS c FROM investment_subscription_table GROUP BY 1");
  const ps = await L("SELECT package_status AS s, COUNT(*) AS c FROM investment_subscription_table GROUP BY 1");
  console.log("transaction_status: " + tx.map((r) => `${str(r.s) || "null"}=${n(Number(r.c))}`).join("  "));
  console.log("package_status:     " + ps.map((r) => `${str(r.s) || "null"}=${n(Number(r.c))}`).join("  "));
  const pairs = await L(
    "SELECT COUNT(*) AS c FROM (SELECT 1 FROM investment_subscription_table GROUP BY member_user_id, member_package_id) x",
  );
  const orphan = await L(
    `SELECT COUNT(*) AS c FROM investment_subscription_table s
     LEFT JOIN members m ON m.member_user_id = s.member_user_id WHERE m.id IS NULL`,
  );
  console.log(`User+package pairs: ${n(Number(pairs[0]?.c))} · rows with unknown member: ${n(Number(orphan[0]?.c))}`);

  section("New database");
  if (!(await hasMigration())) {
    console.log("database/008_legacy_import.sql has NOT been run yet — run it before importing.");
  } else {
    const done = await N("SELECT COUNT(*) AS c FROM users WHERE legacy_user_id IS NOT NULL");
    const waiting = await N("SELECT COUNT(*) AS c FROM users WHERE legacy_password IS NOT NULL");
    console.log(`Imported users: ${n(Number(done[0]?.c))} · still on old password (not logged in yet): ${n(Number(waiting[0]?.c))}`);
  }
}

// ------------------------------------------------------------------ check-login
async function checkLogin() {
  const [login, password] = positional;
  if (!login || !password) {
    console.error('Usage: npm run legacy -- check-login <user ID | username | email> "<password>"');
    process.exit(1);
  }
  const rows = await L(
    `SELECT member_user_id, member_username, member_email, member_password, member_login_status
     FROM members WHERE member_user_id = ? OR member_username = ? OR member_email = ? LIMIT 1`,
    [login, login, login],
  );
  const m = rows[0];
  if (!m) {
    console.log(`No member "${login}" in ${LEGACY_DB}.members`);
    return;
  }
  const stored = str(m.member_password);
  const fmt = detectLegacyFormat(stored);
  let ok = false;
  if (fmt === "bcrypt") ok = await verifyPassword(password, stored);
  else if (fmt === "md5" || fmt === "sha1" || fmt === "sha256") ok = verifyLegacyPassword(password, stored, fmt);
  else if (fmt === "plain") ok = stored === password;

  console.log(`Old site  → member ${str(m.member_user_id)} (${str(m.member_username)}), login_status=${str(m.member_login_status)}`);
  console.log(`            password stored as: ${fmt} · password ${ok ? "MATCHES ✓" : "does NOT match ✗"}`);
  if (!ok && fmt === "md5") {
    // Some PHP sites use md5(md5(password)); report it so the import can be adjusted.
    const dbl = createHash("md5").update(createHash("md5").update(password).digest("hex")).digest("hex");
    if (dbl === stored.toLowerCase()) console.log("            (matches md5(md5(password)) — tell me, the importer needs a tweak)");
  }

  if (await hasMigration()) {
    const u = await N("SELECT username, email, status, legacy_password IS NOT NULL AS old FROM users WHERE legacy_user_id = ? LIMIT 1", [
      str(m.member_user_id),
    ]);
    if (u[0])
      console.log(
        `New admin → imported as "${str(u[0].username)}" / ${str(u[0].email)} · ${str(u[0].status)}` +
          (Number(u[0].old) ? " · old password still active until first login" : ""),
      );
    else console.log("New admin → not imported yet (run: npm run legacy -- import)");
  }
}

// ------------------------------------------------------------------ import
async function importAll() {
  if (!(await hasMigration())) {
    console.error("Run database/008_legacy_import.sql first (see the steps). Nothing was changed.");
    process.exit(1);
  }
  console.log(`${DRY_RUN ? "DRY RUN — nothing will be written.\n" : ""}Importing from ${LEGACY_DB} → ${env.DB_NAME}`);

  // ---------------- packages → courses
  const packageToCategory = new Map<number, number>();
  let createdCourses = 0;
  let linkedCourses = 0;
  if (WITH_COURSES) {
    section("Courses");
    const packages = await L("SELECT id, package_name FROM investment_packages ORDER BY id");
    const cats = await N("SELECT id, name, slug, legacy_package_id FROM categories");
    const byLegacy = new Map(cats.filter((c) => c.legacy_package_id !== null).map((c) => [Number(c.legacy_package_id), Number(c.id)]));
    const byName = new Map(cats.map((c) => [str(c.name).toLowerCase(), c]));
    const slugs = new Set(cats.map((c) => str(c.slug)));

    for (const [i, p] of packages.entries()) {
      const pid = Number(p.id);
      let name = (str(p.package_name) || `Package ${pid}`).slice(0, 110);
      if (byLegacy.has(pid)) {
        packageToCategory.set(pid, byLegacy.get(pid)!);
        continue;
      }
      const same = byName.get(name.toLowerCase());
      if (same && same.legacy_package_id === null) {
        // A course with this name already exists: link it instead of creating a duplicate.
        if (!DRY_RUN) await pool.query("UPDATE categories SET legacy_package_id = ? WHERE id = ?", [pid, same.id]);
        packageToCategory.set(pid, Number(same.id));
        linkedCourses++;
        continue;
      }
      if (same) name = `${name} (#${pid})`; // name taken by another imported package
      byName.set(name.toLowerCase(), { id: 0, name, slug: "", legacy_package_id: pid } as unknown as Row);
      let slug = slugify(name) || `package-${pid}`;
      if (slugs.has(slug)) slug = `${slug}-${pid}`;
      slugs.add(slug);
      if (DRY_RUN) {
        packageToCategory.set(pid, -pid);
      } else {
        const [r] = await pool.query<ResultSetHeader>(
          `INSERT INTO categories (legacy_package_id, name, slug, color, description, is_active, sort_order)
           VALUES (?, ?, ?, ?, ?, 1, ?)`,
          [pid, name, slug, COLORS[i % COLORS.length], `Imported from the old site (package #${pid})`, 500 + pid],
        );
        packageToCategory.set(pid, r.insertId);
      }
      createdCourses++;
      console.log(`  + ${name}  →  /videos/${slug}`);
    }
    console.log(`Courses created: ${createdCourses} · linked to existing: ${linkedCourses} · already imported: ${packageToCategory.size - createdCourses - linkedCourses}`);
  }

  // ---------------- members → users
  section("Users");
  const members = await L(
    `SELECT member_user_id, member_username, member_first_name, member_last_name, member_email, member_contact,
            member_password, member_login_status, member_registration_date_time
     FROM members ORDER BY id`,
  );
  const existing = await N("SELECT id, legacy_user_id, username, email, last_login_at FROM users");
  // database/009 adds users.legacy_username (log in with the old username too)
  const withLegacyUsername =
    Number((await N("SELECT COUNT(*) AS c FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'legacy_username'"))[0]?.c) === 1;
  if (!withLegacyUsername) console.log("  (run database/009_legacy_username.sql to allow login with the old username)");
  const byLegacyId = new Map(existing.filter((u) => u.legacy_user_id).map((u) => [str(u.legacy_user_id).toLowerCase(), u]));
  const usernames = new Set(existing.map((u) => str(u.username).toLowerCase()));
  const emails = new Set(existing.map((u) => str(u.email).toLowerCase()));

  const stats = { inserted: 0, updated: 0, skippedNoId: 0, placeholderEmail: 0, noPassword: 0, bcrypt: 0, legacyHash: 0, plain: 0 };
  const toInsert: unknown[][] = [];
  const legacyIdToUserId = new Map<string, number>();
  const seen = new Set<string>();

  for (const m of members) {
    const legacyId = str(m.member_user_id).slice(0, 100);
    const key = legacyId.toLowerCase();
    if (!legacyId || seen.has(key)) {
      stats.skippedNoId++;
      continue;
    }
    seen.add(key);

    const oldUsername = str(m.member_username).slice(0, 100) || null;
    const name = (`${str(m.member_first_name)} ${str(m.member_last_name)}`.trim() || str(m.member_username) || legacyId).slice(0, 120);
    const phone = str(m.member_contact).slice(0, 20) || null;
    const status = str(m.member_login_status) === ACTIVE_STATUS ? "active" : "inactive";
    const created = validDate(m.member_registration_date_time);

    // Password → (password_hash, legacy_password, legacy_password_algo)
    const raw = str(m.member_password);
    const fmt = detectLegacyFormat(raw);
    const unusable = `!legacy-${randomBytes(12).toString("hex")}`; // never a valid bcrypt hash
    let pw: [string, string | null, string | null];
    if (fmt === "bcrypt") {
      pw = [raw, null, null];
      stats.bcrypt++;
    } else if (fmt === "md5" || fmt === "sha1" || fmt === "sha256") {
      pw = [unusable, raw.toLowerCase(), fmt];
      stats.legacyHash++;
    } else if (fmt === "plain") {
      pw = [unusable, createHash("sha256").update(raw).digest("hex"), "sha256"];
      stats.plain++;
    } else {
      pw = [unusable, null, null];
      stats.noPassword++;
    }

    const found = byLegacyId.get(key);
    if (found) {
      legacyIdToUserId.set(key, Number(found.id));
      if (!DRY_RUN) {
        // Keep the password a user already uses here (they logged in, or an admin reset it).
        const keepPassword = found.last_login_at !== null;
        await pool.query(
          keepPassword
            ? `UPDATE users SET name = ?, phone = ?, status = ?${withLegacyUsername ? ", legacy_username = ?" : ""} WHERE id = ?`
            : `UPDATE users SET name = ?, phone = ?, status = ?${withLegacyUsername ? ", legacy_username = ?" : ""},
                 password_hash = ?, legacy_password = ?, legacy_password_algo = ? WHERE id = ? AND last_login_at IS NULL`,
          keepPassword
            ? [name, phone, status, ...(withLegacyUsername ? [oldUsername] : []), found.id]
            : [name, phone, status, ...(withLegacyUsername ? [oldUsername] : []), ...pw, found.id],
        );
      }
      stats.updated++;
      continue;
    }

    let username = legacyId.slice(0, 60);
    for (let i = 2; usernames.has(username.toLowerCase()); i++) username = `${legacyId.slice(0, 55)}-${i}`;
    usernames.add(username.toLowerCase());

    let email = str(m.member_email).toLowerCase();
    if (!isEmail(email) || emails.has(email)) {
      email = `${slugify(legacyId) || randomBytes(4).toString("hex")}@${PLACEHOLDER_DOMAIN}`;
      for (let i = 2; emails.has(email); i++) email = `${slugify(legacyId)}-${i}@${PLACEHOLDER_DOMAIN}`;
      stats.placeholderEmail++;
    }
    emails.add(email);

    toInsert.push([legacyId, ...(withLegacyUsername ? [oldUsername] : []), name, username, email, phone, ...pw, status, created ?? new Date()]);
    stats.inserted++;
  }

  if (!DRY_RUN && toInsert.length) {
    for (let i = 0; i < toInsert.length; i += 500) {
      await pool.query(
        `INSERT INTO users (legacy_user_id, ${withLegacyUsername ? "legacy_username, " : ""}name, username, email, phone,
           password_hash, legacy_password, legacy_password_algo, status, created_at)
         VALUES ?`,
        [toInsert.slice(i, i + 500)],
      );
      process.stdout.write(`\r  inserted ${n(Math.min(i + 500, toInsert.length))} / ${n(toInsert.length)}`);
    }
    process.stdout.write("\n");
    const ids = await N("SELECT id, legacy_user_id FROM users WHERE legacy_user_id IS NOT NULL");
    for (const u of ids) legacyIdToUserId.set(str(u.legacy_user_id).toLowerCase(), Number(u.id));
  }
  console.log(
    `New users: ${n(stats.inserted)} · updated: ${n(stats.updated)} · skipped (no/duplicate user ID): ${n(stats.skippedNoId)}\n` +
      `Placeholder emails (@${PLACEHOLDER_DOMAIN}): ${n(stats.placeholderEmail)}\n` +
      `Passwords → bcrypt: ${n(stats.bcrypt)} · old hash (upgraded at first login): ${n(stats.legacyHash)} · ` +
      `plain text (stored hashed): ${n(stats.plain)} · empty (admin must set one): ${n(stats.noPassword)}`,
  );

  // ---------------- subscriptions → course access
  if (WITH_COURSES) {
    section("Course access");
    const subs = await L(
      `SELECT member_user_id AS uid, member_package_id AS pid,
              MAX(NULLIF(member_package_expire_date, '0000-00-00')) AS expires,
              SUM(member_package_expire_date IS NULL OR member_package_expire_date = '0000-00-00') AS open_rows
       FROM investment_subscription_table
       ${ONLY_ACTIVE_PACKAGES ? "WHERE package_status = 1" : ""}
       GROUP BY member_user_id, member_package_id`,
    );
    const grants: unknown[][] = [];
    let noUser = 0;
    let noCourse = 0;
    for (const s of subs) {
      const userId = legacyIdToUserId.get(str(s.uid).toLowerCase()) ?? (DRY_RUN && seen.has(str(s.uid).toLowerCase()) ? -1 : undefined);
      const catId = packageToCategory.get(Number(s.pid));
      if (userId === undefined) {
        noUser++;
        continue;
      }
      if (catId === undefined) {
        noCourse++;
        continue;
      }
      const expires = Number(s.open_rows) > 0 || !validDate(s.expires) ? null : `${str(s.expires).slice(0, 10)} 23:59:59`;
      grants.push([userId, catId, expires]);
    }
    if (!DRY_RUN) {
      for (let i = 0; i < grants.length; i += 1000) {
        await pool.query(
          `INSERT INTO user_category_access (user_id, category_id, expires_at) VALUES ?
           ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at)`,
          [grants.slice(i, i + 1000)],
        );
      }
    }
    const expired = grants.filter((g) => g[2] !== null && new Date(String(g[2]).replace(" ", "T") + "Z").getTime() < Date.now()).length;
    console.log(
      `Access granted: ${n(grants.length)} (of which already expired: ${n(expired)}) · ` +
        `skipped — unknown member: ${n(noUser)}, unknown package: ${n(noCourse)}`,
    );
  }

  console.log(
    DRY_RUN
      ? "\nDry run finished. Run without --dry-run to import."
      : "\nDone. Old members can now log in at /login with their old user ID (or email) and old password.",
  );
}

// ------------------------------------------------------------------ run
try {
  if (command === "inspect") await inspect();
  else if (command === "check-login") await checkLogin();
  else if (command === "import") await importAll();
  else {
    console.error(`Unknown command "${command}". Use: inspect | check-login | import`);
    process.exitCode = 1;
  }
} catch (err) {
  const e = err as { code?: string; message?: string };
  if (e.code === "ER_DBACCESS_DENIED_ERROR" || e.code === "ER_TABLEACCESS_DENIED_ERROR")
    console.error(`\nThe DB user in .env can't read ${LEGACY_DB}. Grant it (see the steps) or set LEGACY_DB_USER / LEGACY_DB_PASSWORD in .env.`);
  else if (e.code === "ER_BAD_DB_ERROR") console.error(`\nDatabase ${LEGACY_DB} not found. Import udaan_udaan.sql first.`);
  else console.error("\n" + (e.message ?? String(err)));
  process.exitCode = 1;
} finally {
  await legacy.end();
  await pool.end();
}
