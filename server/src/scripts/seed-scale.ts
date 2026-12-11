/**
 * Load test data to check how the admin panel and website behave at scale.
 *
 *   npx tsx --env-file=.env src/scripts/seed-scale.ts
 *   npx tsx --env-file=.env src/scripts/seed-scale.ts --videos=10000 --users=10000 --categories=40 --requests=3000
 *   npx tsx --env-file=.env src/scripts/seed-scale.ts --clean      ← removes ALL demo data again
 *
 * Everything it creates is marked so it can be removed safely:
 *   courses  slug  "demo-course-…"     videos slug "demo-video-…"
 *   users    email "…@demo.udaan.test" (password for every demo user: Demo@12345)
 * Your real courses, videos, users and admins are never touched.
 */
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { hashPassword } from "../utils/crypto.js";

// ---------------------------------------------------------------- options
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? "true"];
  }),
) as Record<string, string>;

const N_CATEGORIES = Math.min(Number(args.categories ?? 40), 1000);
const N_VIDEOS = Math.min(Number(args.videos ?? 10_000), 200_000);
const N_USERS = Math.min(Number(args.users ?? 10_000), 200_000);
const N_REQUESTS = Math.min(Number(args.requests ?? 3_000), 200_000);
const BATCH = 1000;
const DEMO_EMAIL = "@demo.udaan.test";
const DEMO_PASSWORD = "Demo@12345";

// ---------------------------------------------------------------- helpers
// Deterministic random numbers so every run produces the same data.
let seed = 20261210;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const daysAgo = (max: number) => new Date(Date.now() - rand() * max * 24 * 3600 * 1000);
const pad = (n: number, w: number) => String(n).padStart(w, "0");

async function insertBatches(sql: string, rows: unknown[][], label: string) {
  let done = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    // `VALUES ?` with a nested array makes one multi-row INSERT per batch (values are escaped by mysql2).
    await pool.query<ResultSetHeader>(sql, [chunk]);
    done += chunk.length;
    process.stdout.write(`\r  ${label}: ${done.toLocaleString("en-IN")} / ${rows.length.toLocaleString("en-IN")}`);
  }
  process.stdout.write("\n");
}

async function count(sql: string, params: unknown[] = []) {
  const [rows] = await pool.query<RowDataPacket[]>(sql, params);
  return Number((rows[0] as { n: number } | undefined)?.n ?? 0);
}

// ---------------------------------------------------------------- word lists
const COLORS = ["#2563EB", "#059669", "#D97706", "#7C3AED", "#DB2777", "#0891B2", "#DC2626", "#4F46E5", "#65A30D", "#C5A457"];
const SUBJECTS = ["Leadership", "Sales", "Investing", "Real Estate", "Communication", "Finance", "Marketing", "Negotiation",
  "Productivity", "Public Speaking", "Wealth", "Career", "Networking", "Property Law", "Personal Branding", "Mindset"];
const LEVELS = ["Beginner friendly", "Intermediate", "Advanced", "Expert insights", "Practical guide"];
const ADJ = ["Smart", "Practical", "Modern", "Essential", "Advanced", "Simple", "Powerful", "Complete", "Quick", "Proven"];
const NOUN = ["strategies", "habits", "techniques", "principles", "mistakes to avoid", "frameworks", "case studies", "tips", "skills", "secrets"];
const TOPICS = ["Career skills", "Expert webinar", "Money essentials", "Networking", "Property essentials", "Workplace skills", "Investment guide", "Practical guide"];
const FIRST = ["Aarav", "Vivaan", "Aditya", "Ananya", "Diya", "Ishaan", "Kavya", "Rohan", "Priya", "Sneha", "Arjun", "Meera", "Rahul", "Pooja", "Karan", "Neha", "Sagar", "Riya", "Aman", "Nisha"];
const LAST = ["Sharma", "Verma", "Gupta", "Singh", "Patel", "Kumar", "Mehta", "Joshi", "Thapa", "Gautam", "Reddy", "Nair", "Das", "Shrestha", "Yadav", "Chopra"];
const MESSAGES = [null, null, "I'm in the current batch, please give access.", "Need this for my team training.",
  "My manager asked me to watch this.", "Can I get the full course please?", "Access for exam preparation."];

// ---------------------------------------------------------------- clean
async function clean() {
  console.log("Removing demo data…");
  const [r1] = await pool.query<ResultSetHeader>(
    "DELETE r FROM access_requests r JOIN users u ON u.id = r.user_id WHERE u.email LIKE ?", [`%${DEMO_EMAIL}`]);
  const [r2] = await pool.query<ResultSetHeader>("DELETE FROM users WHERE email LIKE ?", [`%${DEMO_EMAIL}`]);
  await pool.query("UPDATE categories SET featured_video_id = NULL WHERE slug LIKE 'demo-course-%'");
  const [r3] = await pool.query<ResultSetHeader>("DELETE FROM videos WHERE slug LIKE 'demo-video-%'");
  const [r4] = await pool.query<ResultSetHeader>("DELETE FROM categories WHERE slug LIKE 'demo-course-%'");
  console.log(`  requests ${r1.affectedRows}, users ${r2.affectedRows}, videos ${r3.affectedRows}, courses ${r4.affectedRows} removed.`);
  console.log("  (Course and single-video access of demo users was removed with them.)");
}

// ---------------------------------------------------------------- seed
async function seedAll() {
  const started = Date.now();

  const [[admin]] = await pool.query<RowDataPacket[]>("SELECT id FROM admins ORDER BY id LIMIT 1");
  if (!admin) throw new Error("No admin found. Run `npm run create-admin` first.");
  const adminId = Number(admin.id);

  if ((await count("SELECT COUNT(*) AS n FROM categories WHERE slug LIKE 'demo-course-%'")) > 0) {
    throw new Error("Demo data already exists. Run with --clean first, then seed again.");
  }

  console.log(`Seeding ${N_CATEGORIES} courses, ${N_VIDEOS.toLocaleString("en-IN")} videos, ` +
    `${N_USERS.toLocaleString("en-IN")} users, ${N_REQUESTS.toLocaleString("en-IN")} requests…`);

  // Courses
  const courseRows = Array.from({ length: N_CATEGORIES }, (_, i) => {
    const subject = SUBJECTS[i % SUBJECTS.length]!;
    const n = pad(i + 1, 3);
    return [
      `Demo ${subject} ${n}`, `demo-course-${n}`, COLORS[i % COLORS.length]!, `Demo course about ${subject.toLowerCase()}`,
      `Master ${subject.toLowerCase()}`, "step by step.", `Everything you need to know about ${subject.toLowerCase()}.`,
      pick(LEVELS), rand() > 0.1 ? 1 : 0, 100 + i, adminId,
    ];
  });
  await insertBatches(
    `INSERT INTO categories (name, slug, color, description, hero_title_1, hero_title_2, hero_blurb, hero_level,
                             is_active, sort_order, created_by) VALUES ?`,
    courseRows, "courses");
  const [cats] = await pool.query<RowDataPacket[]>("SELECT id FROM categories WHERE slug LIKE 'demo-course-%' ORDER BY id");
  const catIds = cats.map((c) => Number(c.id));

  // Videos (no files: they show "coming soon" on the website; ~85% published)
  const videoRows = Array.from({ length: N_VIDEOS }, (_, i) => {
    const created = daysAgo(365);
    const published = rand() < 0.85;
    return [
      catIds[i % catIds.length]!, `${pick(ADJ)} ${pick(SUBJECTS).toLowerCase()} ${pick(NOUN)} #${i + 1}`,
      `demo-video-${pad(i + 1, 6)}`, pick(TOPICS), int(300, 3600), published ? "published" : "draft",
      published ? created : null, adminId, created,
    ];
  });
  await insertBatches(
    `INSERT INTO videos (category_id, title, slug, topic, duration_sec, status, published_at, created_by, created_at) VALUES ?`,
    videoRows, "videos");
  const [vids] = await pool.query<RowDataPacket[]>(
    "SELECT id, category_id FROM videos WHERE slug LIKE 'demo-video-%' ORDER BY id");
  const videos = vids.map((v) => ({ id: Number(v.id), categoryId: Number(v.category_id) }));

  // Featured video per course
  await pool.query(
    `UPDATE categories c
     JOIN (SELECT category_id, MIN(id) AS vid FROM videos WHERE slug LIKE 'demo-video-%' GROUP BY category_id) f
       ON f.category_id = c.id
     SET c.featured_video_id = f.vid
     WHERE c.slug LIKE 'demo-course-%'`);

  // Users (one bcrypt hash reused — hashing 10k passwords would take minutes)
  const hash = await hashPassword(DEMO_PASSWORD);
  const userRows = Array.from({ length: N_USERS }, (_, i) => {
    const first = pick(FIRST);
    const last = pick(LAST);
    const n = pad(i + 1, 6);
    return [
      `${first} ${last}`, `demo.user${n}`, `demo.user${n}${DEMO_EMAIL}`, `98${pad(int(0, 99_999_999), 8)}`,
      hash, rand() < 0.93 ? "active" : "inactive", rand() < 0.7 ? daysAgo(60) : null, adminId, daysAgo(400),
    ];
  });
  await insertBatches(
    `INSERT INTO users (name, username, email, phone, password_hash, status, last_login_at, created_by, created_at) VALUES ?`,
    userRows, "users");
  const [us] = await pool.query<RowDataPacket[]>("SELECT id FROM users WHERE email LIKE ? ORDER BY id", [`%${DEMO_EMAIL}`]);
  const userIds = us.map((u) => Number(u.id));

  // Course access: 0–3 courses per user, some with an expiry date
  const courseGrants: unknown[][] = [];
  for (const uid of userIds) {
    const howMany = int(0, 3);
    const chosen = new Set<number>();
    while (chosen.size < howMany) chosen.add(pick(catIds));
    for (const cid of chosen) {
      const expires = rand() < 0.25 ? new Date(Date.now() + int(-30, 365) * 24 * 3600 * 1000) : null;
      courseGrants.push([uid, cid, adminId, expires]);
    }
  }
  await insertBatches(
    "INSERT IGNORE INTO user_category_access (user_id, category_id, granted_by, expires_at) VALUES ?",
    courseGrants, "course access");

  // Single-video access: ~30% of users get 1–5 extra videos
  const videoGrants: unknown[][] = [];
  for (const uid of userIds) {
    if (rand() > 0.3) continue;
    const chosen = new Set<number>();
    const howMany = int(1, 5);
    while (chosen.size < howMany) chosen.add(pick(videos).id);
    for (const vid of chosen) videoGrants.push([uid, vid, adminId, null]);
  }
  await insertBatches(
    "INSERT IGNORE INTO user_video_access (user_id, video_id, granted_by, expires_at) VALUES ?",
    videoGrants, "single-video access");

  // Access requests: 60% pending, 25% approved, 15% rejected
  const requestRows = Array.from({ length: N_REQUESTS }, () => {
    const v = pick(videos);
    const scope = rand() < 0.7 ? "video" : "course";
    const r = rand();
    const status = r < 0.6 ? "pending" : r < 0.85 ? "approved" : "rejected";
    const created = daysAgo(60);
    const handled = status === "pending" ? null : new Date(created.getTime() + int(1, 72) * 3600 * 1000);
    return [
      pick(userIds), scope, scope === "video" ? v.id : null, v.categoryId, pick(MESSAGES), status,
      status === "approved" ? scope : null, status === "rejected" ? "Not part of your plan" : null,
      status === "pending" ? null : adminId, handled, created,
    ];
  });
  await insertBatches(
    `INSERT INTO access_requests (user_id, scope, video_id, category_id, message, status, granted_scope, admin_note,
                                  handled_by, handled_at, created_at) VALUES ?`,
    requestRows, "access requests");

  console.log(`\n✓ Done in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  console.log(`  Demo users log in at /login with e.g.  demo.user000001  /  ${DEMO_PASSWORD}`);
  console.log("  Remove everything again with:  npx tsx --env-file=.env src/scripts/seed-scale.ts --clean\n");
}

try {
  if (args.clean) await clean();
  else await seedAll();
} catch (err) {
  console.error(`\n✗ ${(err as Error).message}\n`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
