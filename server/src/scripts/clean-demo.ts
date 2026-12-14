/**
 * Remove ALL demo / test data, keep real data.
 *
 *   npx tsx --env-file=.env src/scripts/clean-demo.ts          ← preview: shows what would be removed
 *   npx tsx --env-file=.env src/scripts/clean-demo.ts --yes    ← really remove it
 *
 * Removed:
 *   1. Scale-test data (seed-scale.ts): courses "demo-course-…", videos "demo-video-…",
 *      users "…@demo.udaan.test" and their access requests
 *   2. Starter samples (002_seed.sql): the 12 sample videos — only while they still have no file/link —
 *      and the 4 sample courses (Education, Wealth Management, Community Development, Property Solutions)
 *      once they have no videos left
 *   3. The test login (seed-test-user.ts): username "testuser" / test@udaan.com
 *   4. Empty courses named "test"
 *
 * Kept: admins, imported members (legacy), Educational Packages, YouTube courses/videos, any course or
 * video with a real file or link, audit log. Sample courses you already filled with real videos are kept.
 */
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import { removeKey } from "../storage/storage.js";

const YES = process.argv.slice(2).some((a) => a.replace(/^-+/, "") === "yes");
type Row = RowDataPacket & Record<string, unknown>;
const q = async (sql: string, p: unknown[] = []) => (await pool.query<Row[]>(sql, p))[0];
const ex = async (sql: string, p: unknown[] = []) => (await pool.query<ResultSetHeader>(sql, p))[0].affectedRows;
const n = (x: unknown) => Number(x ?? 0).toLocaleString("en-IN");

const SAMPLE_COURSES = ["education", "wealth-management", "community-development", "property-solutions"];
const SAMPLE_VIDEOS = [
  "build-a-career-that-grows-with-you", "mastering-wealth-management", "building-thriving-communities",
  "modern-property-investment-strategies", "skills-for-your-next-career-move", "make-your-money-work-smarter",
  "the-power-of-meaningful-connections", "what-to-look-for-in-your-first-property", "communicate-with-confidence-at-work",
  "build-better-saving-habits", "create-an-impact-in-your-community", "understanding-long-term-property-value",
];
const ph = (a: unknown[]) => a.map(() => "?").join(",");

// Which rows count as demo
const DEMO_VIDEOS_SQL = `
  SELECT v.id, v.video_path, v.thumbnail_path FROM videos v
  WHERE v.slug LIKE 'demo-video-%'
     OR (v.slug IN (${ph(SAMPLE_VIDEOS)}) AND v.video_path IS NULL AND v.external_url IS NULL)`;
const DEMO_USERS_SQL = `SELECT id FROM users WHERE email LIKE '%@demo.udaan.test' OR (username = 'testuser' AND email = 'test@udaan.com')`;

async function report() {
  const users = await q(`SELECT COUNT(*) AS c FROM (${DEMO_USERS_SQL}) x`);
  const videos = await q(`SELECT COUNT(*) AS c FROM (${DEMO_VIDEOS_SQL}) x`, SAMPLE_VIDEOS);
  const demoCourses = await q("SELECT COUNT(*) AS c FROM categories WHERE slug LIKE 'demo-course-%'");
  const sample = await q(
    `SELECT c.name, (SELECT COUNT(*) FROM videos v WHERE v.category_id = c.id
        AND NOT (v.slug IN (${ph(SAMPLE_VIDEOS)}) AND v.video_path IS NULL AND v.external_url IS NULL)) AS real_videos
     FROM categories c WHERE c.slug IN (${ph(SAMPLE_COURSES)})`,
    [...SAMPLE_VIDEOS, ...SAMPLE_COURSES],
  );
  const testCourses = await q(
    "SELECT c.name FROM categories c WHERE LOWER(c.name) = 'test' AND NOT EXISTS (SELECT 1 FROM videos v WHERE v.category_id = c.id)",
  );
  const requests = await q(
    `SELECT COUNT(*) AS c FROM access_requests WHERE user_id IN (${DEMO_USERS_SQL})
       OR category_id IN (SELECT id FROM categories WHERE slug LIKE 'demo-course-%')`,
  );

  console.log("Demo / test data found:");
  console.log(`  users (demo + test login)      ${n(users[0]?.c)}`);
  console.log(`  videos (demo + empty samples)  ${n(videos[0]?.c)}`);
  console.log(`  demo courses                   ${n(demoCourses[0]?.c)}`);
  console.log(`  access requests of the above   ${n(requests[0]?.c)}`);
  for (const s of sample) {
    console.log(`  sample course "${s.name}"`.padEnd(48) + (Number(s.real_videos) ? `KEPT (has ${s.real_videos} real video(s))` : "remove"));
  }
  for (const t of testCourses) console.log(`  empty course "${t.name}"`.padEnd(48) + "remove");
}

async function clean() {
  // 1. users (access, video access, requests and sessions go with them — ON DELETE CASCADE)
  const users = await ex(`DELETE FROM users WHERE id IN (SELECT id FROM (${DEMO_USERS_SQL}) x)`);

  // 2. videos (+ their files, if any)
  const vids = await q(DEMO_VIDEOS_SQL, SAMPLE_VIDEOS);
  const ids = vids.map((v) => Number(v.id));
  let videos = 0;
  for (let i = 0; i < ids.length; i += 1000) {
    const chunk = ids.slice(i, i + 1000);
    await pool.query(`UPDATE categories SET featured_video_id = NULL WHERE featured_video_id IN (${ph(chunk)})`, chunk);
    videos += await ex(`DELETE FROM videos WHERE id IN (${ph(chunk)})`, chunk);
  }
  for (const v of vids) {
    await removeKey(v.video_path as string | null);
    await removeKey(v.thumbnail_path as string | null);
  }

  // 3. courses: demo courses, sample courses that are now empty, empty "test" courses
  const courses = await ex(
    `DELETE c FROM categories c
     WHERE (c.slug LIKE 'demo-course-%' OR c.slug IN (${ph(SAMPLE_COURSES)}) OR LOWER(c.name) = 'test')
       AND NOT EXISTS (SELECT 1 FROM videos v WHERE v.category_id = c.id)`,
    SAMPLE_COURSES,
  );
  console.log(`\nRemoved: ${n(users)} users · ${n(videos)} videos · ${n(courses)} courses (their access and requests went with them).`);
}

try {
  await report();
  if (YES) await clean();
  else console.log("\nPreview only — nothing removed. Run again with --yes to remove this data.");
} catch (e) {
  console.error("\n" + ((e as Error).message ?? String(e)));
  process.exitCode = 1;
} finally {
  await pool.end();
}
