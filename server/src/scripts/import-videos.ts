/**
 * Bulk-add REAL YouTube videos to courses (as video links — nothing is downloaded or re-hosted).
 * Titles, durations, descriptions, chapters (from description timestamps) and thumbnails come
 * straight from YouTube. Runs again safely: a video already in the database is skipped.
 *
 * Needs a free YouTube Data API v3 key in server/.env:   YOUTUBE_API_KEY=AIza...
 * (console.cloud.google.com → APIs & Services → enable "YouTube Data API v3" → Credentials → API key)
 * 1,000 videos use about 40 of the 10,000 free daily quota units.
 *
 * 1) Many courses at once — a CSV "map" file (one line per playlist or channel):
 *      course,source
 *      Educational Package 1,https://www.youtube.com/playlist?list=PLxxxxxxxx
 *      Wealth Management,https://www.youtube.com/@SomeChannel
 *    npm run videos:import -- --map=youtube-courses.csv --create-courses
 *
 * 2) One playlist or channel into one course:
 *    npm run videos:import -- --source="https://www.youtube.com/playlist?list=PL..." --course="Education"
 *
 * 3) Your own list of video links — a CSV file:
 *      course,url,title,topic
 *      Education,https://youtu.be/xxxxxxxxxxx,,Career skills
 *    npm run videos:import -- --csv=videos.csv --create-courses
 *    (empty title/duration are filled from YouTube)
 *
 * Options
 *   --limit=200          max videos per source (default: all)
 *   --create-courses     create a course if its name doesn't exist yet (otherwise it is skipped)
 *   --draft              save as draft instead of published
 *   --preview            show what would be added, write nothing  (npm eats "--dry-run", so use this)
 */
import { readFile } from "node:fs/promises";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";

// ------------------------------------------------------------------ options
// Options work with or without leading dashes: `--user=root` or `user=root`.
// (New npm versions reject unknown --flags after `npm run x --`, so `npm run x -- user=root` is the safe form.)
const flags = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^-+/, "").split("=");
    return [k, v.length ? v.join("=") : "true"];
  }),
) as Record<string, string>;
const KEY = process.env.YOUTUBE_API_KEY ?? "";
const LIMIT = flags.limit ? Math.max(1, Number(flags.limit)) : Infinity;
const PREVIEW = flags.preview === "true" || flags["dry-run"] === "true";
const STATUS = flags.draft === "true" ? "draft" : "published";
const CREATE_COURSES = flags["create-courses"] === "true";
const COLORS = ["#2563EB", "#059669", "#D97706", "#7C3AED", "#DB2777", "#0891B2", "#DC2626", "#4F46E5", "#65A30D", "#C5A457"];

// ------------------------------------------------------------------ helpers
type Row = RowDataPacket & Record<string, unknown>;
const q = async (sql: string, params: unknown[] = []) => (await pool.query<Row[]>(sql, params))[0];
const n = (x: number) => x.toLocaleString("en-IN");
const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9\s-]/g, "").trim().replace(/[\s_-]+/g, "-").slice(0, 180) || "video";

/** Very small CSV reader (handles quotes and commas inside quotes). */
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cur: string[] = [];
  let cell = "";
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQ) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ",") { cur.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      cur.push(cell); cell = "";
      if (cur.some((c) => c.trim())) rows.push(cur);
      cur = [];
    } else cell += ch;
  }
  cur.push(cell);
  if (cur.some((c) => c.trim())) rows.push(cur);
  const [head, ...body] = rows;
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase().replace(/^﻿/, ""));
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

/** PT1H2M3S → seconds */
function isoDuration(d: string | undefined) {
  const m = d?.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (Number(m[1] ?? 0) * 86400) + (Number(m[2] ?? 0) * 3600) + (Number(m[3] ?? 0) * 60) + Number(m[4] ?? 0);
}

/** YouTube chapters: description lines like "0:00 Intro", "12:30 Next part" (first one must be 0:00). */
function chaptersFrom(description: string, duration: number) {
  const out: { title: string; startSec: number }[] = [];
  for (const line of description.split(/\r?\n/)) {
    const m = line.trim().match(/^[-•*]?\s*\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*[-–—:|]?\s*(.{2,120})$/);
    if (!m) continue;
    const parts = m[1]!.split(":").map(Number);
    const sec = parts.reduce((a, p) => a * 60 + p, 0);
    if (duration && sec >= duration) continue;
    out.push({ title: m[2]!.trim(), startSec: sec });
  }
  if (out.length < 2 || out[0]!.startSec !== 0) return [];
  return out.sort((a, b) => a.startSec - b.startSec).slice(0, 50);
}

function videoIdFrom(url: string): string | null {
  try {
    const u = new URL(url.trim());
    const host = u.hostname.replace(/^www\.|^m\./, "");
    if (host === "youtu.be") return u.pathname.slice(1, 12) || null;
    if (host.endsWith("youtube.com")) {
      if (u.pathname === "/watch") return u.searchParams.get("v");
      return u.pathname.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/)?.[1] ?? null;
    }
  } catch {
    if (/^[A-Za-z0-9_-]{11}$/.test(url.trim())) return url.trim();
  }
  return null;
}

async function yt<T>(path: string, params: Record<string, string>): Promise<T> {
  const u = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [k, v] of Object.entries({ ...params, key: KEY })) u.searchParams.set(k, v);
  const res = await fetch(u);
  const body = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`YouTube API: ${body.error?.message ?? res.status}`);
  return body;
}

/** Playlist ID for a playlist URL/ID or a channel URL/@handle (its "Uploads" playlist). */
async function playlistFor(source: string): Promise<{ id: string; title: string }> {
  const s = source.trim();
  try {
    const u = new URL(s);
    const list = u.searchParams.get("list");
    if (list) return { id: list, title: list };
    const handle = u.pathname.match(/^\/@([\w.-]+)/)?.[1];
    const channelId = u.pathname.match(/^\/channel\/(UC[\w-]{22})/)?.[1];
    if (handle || channelId) {
      const r = await yt<{ items?: { snippet: { title: string }; contentDetails: { relatedPlaylists: { uploads: string } } }[] }>(
        "channels",
        { part: "contentDetails,snippet", ...(handle ? { forHandle: `@${handle}` } : { id: channelId! }) },
      );
      const c = r.items?.[0];
      if (!c) throw new Error(`Channel not found: ${s}`);
      return { id: c.contentDetails.relatedPlaylists.uploads, title: c.snippet.title };
    }
  } catch (e) {
    if (!(e instanceof TypeError)) throw e;
  }
  if (/^@[\w.-]+$/.test(s)) return playlistFor(`https://www.youtube.com/${s}`);
  if (/^(PL|UU|OL|LL|FL)[\w-]{10,}$/.test(s)) return { id: s, title: s };
  throw new Error(`Not a playlist or channel: ${s}`);
}

async function idsFromPlaylist(playlistId: string, limit: number) {
  const ids: string[] = [];
  let pageToken = "";
  do {
    const r = await yt<{ items?: { contentDetails: { videoId: string } }[]; nextPageToken?: string }>("playlistItems", {
      part: "contentDetails",
      playlistId,
      maxResults: "50",
      ...(pageToken ? { pageToken } : {}),
    });
    for (const it of r.items ?? []) ids.push(it.contentDetails.videoId);
    pageToken = r.nextPageToken ?? "";
  } while (pageToken && ids.length < limit);
  return ids.slice(0, limit);
}

interface YtVideo {
  id: string;
  title: string;
  description: string;
  durationSec: number;
  publishedAt: string;
  embeddable: boolean;
  isPrivate: boolean;
}

async function detailsFor(ids: string[]): Promise<Map<string, YtVideo>> {
  const out = new Map<string, YtVideo>();
  for (let i = 0; i < ids.length; i += 50) {
    const r = await yt<{
      items?: {
        id: string;
        snippet: { title: string; description: string; publishedAt: string };
        contentDetails: { duration: string };
        status: { embeddable: boolean; privacyStatus: string };
      }[];
    }>("videos", { part: "snippet,contentDetails,status", id: ids.slice(i, i + 50).join(",") });
    for (const v of r.items ?? []) {
      out.set(v.id, {
        id: v.id,
        title: v.snippet.title,
        description: v.snippet.description ?? "",
        durationSec: isoDuration(v.contentDetails.duration),
        publishedAt: v.snippet.publishedAt,
        embeddable: v.status.embeddable !== false,
        isPrivate: v.status.privacyStatus === "private",
      });
    }
  }
  return out;
}

// ------------------------------------------------------------------ courses
const courseCache = new Map<string, number | null>();
let createdCourses = 0;

async function courseId(nameOrSlug: string): Promise<number | null> {
  const key = nameOrSlug.trim().toLowerCase();
  if (courseCache.has(key)) return courseCache.get(key)!;
  const found = (await q("SELECT id FROM categories WHERE LOWER(name) = ? OR slug = ? LIMIT 1", [key, slugify(nameOrSlug)]))[0];
  let id: number | null = found ? Number(found.id) : null;
  if (!id && CREATE_COURSES) {
    if (PREVIEW) id = -1;
    else {
      let slug = slugify(nameOrSlug).slice(0, 130);
      if ((await q("SELECT 1 FROM categories WHERE slug = ?", [slug])).length) slug = `${slug}-${Date.now().toString(36)}`;
      const max = Number((await q("SELECT COALESCE(MAX(sort_order),0) AS m FROM categories"))[0]?.m ?? 0);
      const [r] = await pool.query<ResultSetHeader>(
        "INSERT INTO categories (name, slug, color, is_active, sort_order) VALUES (?, ?, ?, 1, ?)",
        [nameOrSlug.trim().slice(0, 120), slug, COLORS[createdCourses % COLORS.length], max + 1],
      );
      id = r.insertId;
    }
    createdCourses++;
    console.log(`  + created course "${nameOrSlug.trim()}"`);
  }
  courseCache.set(key, id);
  return id;
}

// ------------------------------------------------------------------ insert
const stats = { added: 0, existing: 0, skipped: 0 };
const perCourse = new Map<string, number>();

async function addVideo(course: string, catId: number, v: YtVideo, extra: { title?: string; topic?: string }) {
  const url = `https://www.youtube.com/watch?v=${v.id}`;
  if ((await q("SELECT 1 FROM videos WHERE external_url = ? LIMIT 1", [url])).length) {
    stats.existing++;
    return;
  }
  if (!v.embeddable || v.isPrivate) {
    stats.skipped++;
    console.log(`    skip ${v.id} (${v.isPrivate ? "private" : "embedding disabled by owner"})`);
    return;
  }
  const title = (extra.title || v.title).slice(0, 200);
  let slug = slugify(title);
  if ((await q("SELECT 1 FROM videos WHERE slug = ? LIMIT 1", [slug])).length) slug = `${slug.slice(0, 200)}-${v.id.toLowerCase()}`;
  const chapters = chaptersFrom(v.description, v.durationSec);
  const published = new Date(v.publishedAt || Date.now()).toISOString().slice(0, 19).replace("T", " ");

  if (!PREVIEW) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [r] = await conn.query<ResultSetHeader>(
        `INSERT INTO videos (category_id, title, slug, description, topic, duration_sec, external_url, external_provider,
                             thumbnail_path, status, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'youtube', ?, ?, ?)`,
        [catId, title, slug, v.description.slice(0, 5000) || null, (extra.topic || "").slice(0, 80) || null, v.durationSec, url,
         `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, STATUS, STATUS === "published" ? published : null],
      );
      if (chapters.length) {
        await conn.query("INSERT INTO video_chapters (video_id, title, start_sec, sort_order) VALUES ?", [
          chapters.map((c, i) => [r.insertId, c.title, c.startSec, i]),
        ]);
      }
      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  }
  stats.added++;
  perCourse.set(course, (perCourse.get(course) ?? 0) + 1);
}

async function importIds(course: string, ids: string[], extras = new Map<string, { title?: string; topic?: string }>()) {
  const catId = await courseId(course);
  if (catId === null) {
    console.log(`  ! course "${course}" not found — add --create-courses to create it. ${ids.length} video(s) skipped.`);
    stats.skipped += ids.length;
    return;
  }
  const details = await detailsFor([...new Set(ids)]);
  for (const id of new Set(ids)) {
    const v = details.get(id);
    if (!v) {
      stats.skipped++;
      console.log(`    skip ${id} (deleted, private or not found)`);
      continue;
    }
    await addVideo(course, catId, v, extras.get(id) ?? {});
  }
  console.log(`  ${course}: ${n(perCourse.get(course) ?? 0)} added so far`);
}

// ------------------------------------------------------------------ run
async function main() {
  if (!KEY) {
    console.error("YOUTUBE_API_KEY is missing in server/.env — see the top of this file for how to get a free key.");
    process.exit(1);
  }
  const cols = await q(
    "SELECT COUNT(*) AS c FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'videos' AND column_name = 'external_url'",
  );
  if (Number(cols[0]?.c) !== 1) {
    console.error("Run database/011_video_links.sql (or npm run db:migrate) first. Nothing was changed.");
    process.exit(1);
  }
  console.log(`${PREVIEW ? "PREVIEW — nothing will be written.\n" : ""}Importing YouTube videos as ${STATUS}…\n`);

  if (flags.map) {
    const rows = parseCsv(await readFile(flags.map, "utf8"));
    for (const r of rows) {
      if (!r.course || !r.source) continue;
      const pl = await playlistFor(r.source);
      console.log(`▶ ${r.course}  ←  ${pl.title}`);
      await importIds(r.course, await idsFromPlaylist(pl.id, LIMIT));
    }
  } else if (flags.source && flags.course) {
    const pl = await playlistFor(flags.source);
    console.log(`▶ ${flags.course}  ←  ${pl.title}`);
    await importIds(flags.course, await idsFromPlaylist(pl.id, LIMIT));
  } else if (flags.csv) {
    const rows = parseCsv(await readFile(flags.csv, "utf8"));
    const byCourse = new Map<string, { ids: string[]; extras: Map<string, { title?: string; topic?: string }> }>();
    for (const r of rows) {
      const id = videoIdFrom(r.url ?? "");
      if (!r.course || !id) {
        stats.skipped++;
        console.log(`    skip row (needs course and a YouTube url): ${r.course ?? ""} ${r.url ?? ""}`);
        continue;
      }
      const g = byCourse.get(r.course) ?? { ids: [] as string[], extras: new Map<string, { title?: string; topic?: string }>() };
      g.ids.push(id);
      g.extras.set(id, { title: r.title, topic: r.topic });
      byCourse.set(r.course, g);
    }
    for (const [course, g] of byCourse) {
      console.log(`▶ ${course}  (${g.ids.length} links)`);
      await importIds(course, g.ids.slice(0, LIMIT), g.extras);
    }
  } else {
    console.error('Use --map=file.csv, or --source="playlist/channel url" --course="Course name", or --csv=videos.csv');
    process.exit(1);
  }

  console.log(
    `\n${PREVIEW ? "Would add" : "Added"} ${n(stats.added)} video(s) · already there ${n(stats.existing)} · skipped ${n(stats.skipped)}` +
      (createdCourses ? ` · new courses ${createdCourses}` : ""),
  );
  for (const [c, k] of perCourse) console.log(`  ${c.padEnd(32)} ${n(k)}`);
}

try {
  await main();
} catch (e) {
  console.error("\n" + ((e as Error).message ?? String(e)));
  process.exitCode = 1;
} finally {
  await pool.end();
}
