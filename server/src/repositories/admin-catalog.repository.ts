import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { execute, query, type SqlParam } from "../config/db.js";

// ---- Categories ------------------------------------------------------------

export interface AdminCategoryRow extends RowDataPacket {
  id: number;
  name: string;
  slug: string;
  color: string;
  description: string | null;
  hero_title_1: string | null;
  hero_title_2: string | null;
  hero_blurb: string | null;
  hero_level: string | null;
  featured_video_id: number | null;
  is_active: boolean;
  sort_order: number;
  video_count: number;
  published_count: number;
  member_count: number;
  created_at: Date;
  updated_at: Date;
}

const SELECT_CATEGORY = `
  SELECT c.id, c.name, c.slug, c.color, c.description, c.hero_title_1, c.hero_title_2, c.hero_blurb, c.hero_level,
         c.featured_video_id, c.is_active, c.sort_order, c.created_at, c.updated_at,
         (SELECT COUNT(*) FROM videos v WHERE v.category_id = c.id) AS video_count,
         (SELECT COUNT(*) FROM videos v WHERE v.category_id = c.id AND v.status = 'published') AS published_count,
         (SELECT COUNT(*) FROM user_category_access a WHERE a.category_id = c.id) AS member_count
  FROM categories c`;

export async function adminListCategories(f: { search?: string; page: number; limit: number }) {
  const params: SqlParam[] = [];
  let where = "";
  if (f.search) {
    where = "WHERE (c.name LIKE ? OR c.slug LIKE ?)";
    const term = `%${f.search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    params.push(term, term);
  }
  const [rows, totals] = await Promise.all([
    query<AdminCategoryRow>(`${SELECT_CATEGORY} ${where} ORDER BY c.sort_order, c.created_at, c.id LIMIT ? OFFSET ?`, [
      ...params,
      f.limit,
      (f.page - 1) * f.limit,
    ]),
    query<RowDataPacket & { total: number }>(`SELECT COUNT(*) AS total FROM categories c ${where}`, params),
  ]);
  return { rows, total: Number(totals[0]?.total ?? 0) };
}

/** Light list (id, name, colour) for dropdowns and access checklists. */
export async function categoryOptions() {
  return query<RowDataPacket & { id: number; name: string; slug: string; color: string; is_active: boolean }>(
    "SELECT id, name, slug, color, is_active FROM categories ORDER BY sort_order, created_at, id",
  );
}

export async function adminFindCategory(id: number) {
  return (await query<AdminCategoryRow>(`${SELECT_CATEGORY} WHERE c.id = ? LIMIT 1`, [id]))[0];
}

export async function categorySlugOrNameTaken(slug: string, name: string, exceptId?: number) {
  const rows = await query<RowDataPacket & { id: number }>(
    `SELECT id FROM categories WHERE (slug = ? OR name = ?) ${exceptId ? "AND id <> ?" : ""} LIMIT 1`,
    exceptId ? [slug, name, exceptId] : [slug, name],
  );
  return rows.length > 0;
}

export interface CategoryInput {
  name: string;
  slug: string;
  color: string;
  description: string | null;
  heroTitle1: string | null;
  heroTitle2: string | null;
  heroBlurb: string | null;
  heroLevel: string | null;
  featuredVideoId: number | null;
  isActive: boolean;
  sortOrder: number;
}

export async function insertCategory(c: CategoryInput, createdBy: number) {
  const r = await execute(
    `INSERT INTO categories (name, slug, color, description, hero_title_1, hero_title_2, hero_blurb, hero_level,
                             featured_video_id, is_active, sort_order, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [c.name, c.slug, c.color, c.description, c.heroTitle1, c.heroTitle2, c.heroBlurb, c.heroLevel,
     c.featuredVideoId, c.isActive ? 1 : 0, c.sortOrder, createdBy],
  );
  return r.insertId;
}

export async function updateCategory(id: number, c: CategoryInput) {
  await execute(
    `UPDATE categories SET name = ?, slug = ?, color = ?, description = ?, hero_title_1 = ?, hero_title_2 = ?,
            hero_blurb = ?, hero_level = ?, featured_video_id = ?, is_active = ?, sort_order = ?
     WHERE id = ?`,
    [c.name, c.slug, c.color, c.description, c.heroTitle1, c.heroTitle2, c.heroBlurb, c.heroLevel,
     c.featuredVideoId, c.isActive ? 1 : 0, c.sortOrder, id],
  );
}

/** Next display order number, so a new course goes to the end of the list. */
export async function nextCategorySortOrder() {
  const rows = await query<RowDataPacket & { next: number | null }>("SELECT MAX(sort_order) + 1 AS next FROM categories");
  return Math.min(9999, Number(rows[0]?.next ?? 1) || 1);
}

export async function setCategoryActive(id: number, active: boolean) {
  await execute("UPDATE categories SET is_active = ? WHERE id = ?", [active ? 1 : 0, id]);
}

export async function deleteCategory(id: number) {
  await execute("DELETE FROM categories WHERE id = ?", [id]);
}

/** Course page player: pick a video, or null = automatic (first video of the course). */
export async function setCategoryFeatured(id: number, videoId: number | null) {
  await execute("UPDATE categories SET featured_video_id = ? WHERE id = ?", [videoId, id]);
}

/** What the course page shows when no video is picked: the first published, playable video
 *  (same order as the website's course list). */
export async function firstPlayableVideoId(categoryId: number) {
  const rows = await query<RowDataPacket & { id: number }>(
    `SELECT id FROM videos
     WHERE category_id = ? AND status = 'published' AND (video_path IS NOT NULL OR external_url IS NOT NULL)
     ORDER BY COALESCE(published_at, created_at) ASC, id ASC
     LIMIT 1`,
    [categoryId],
  );
  return rows[0]?.id ?? null;
}

export async function videoBelongsToCategory(videoId: number, categoryId: number) {
  const rows = await query<RowDataPacket & { id: number }>(
    "SELECT id FROM videos WHERE id = ? AND category_id = ? LIMIT 1",
    [videoId, categoryId],
  );
  return rows.length > 0;
}

// ---- Videos ----------------------------------------------------------------

export interface AdminVideoRow extends RowDataPacket {
  id: number;
  category_id: number;
  category_name: string;
  category_color: string;
  title: string;
  slug: string;
  description: string | null;
  topic: string | null;
  duration_sec: number;
  video_path: string | null;
  external_url: string | null;
  external_provider: string | null;
  thumbnail_path: string | null;
  file_size_bytes: number | null;
  mime_type: string | null;
  status: "draft" | "published";
  published_at: Date | null;
  created_at: Date;
  updated_at: Date;
  /** 1 when this video is its course's featured video (course page player) */
  is_course_featured: number;
}

const SELECT_VIDEO = `
  SELECT v.id, v.category_id, c.name AS category_name, c.color AS category_color, v.title, v.slug, v.description, v.topic,
         v.duration_sec, v.video_path, v.external_url, v.external_provider, v.thumbnail_path, v.file_size_bytes, v.mime_type, v.status,
         v.published_at, v.created_at, v.updated_at,
         (c.featured_video_id IS NOT NULL AND c.featured_video_id = v.id) AS is_course_featured
  FROM videos v
  JOIN categories c ON c.id = v.category_id`;

// Whitelisted ORDER BY clauses (never built from user input directly).
const VIDEO_SORT = {
  newest: "v.created_at DESC, v.id DESC",
  oldest: "v.created_at ASC, v.id ASC",
  title: "v.title ASC, v.id ASC",
  duration: "v.duration_sec DESC, v.id DESC",
} as const;
export type VideoSort = keyof typeof VIDEO_SORT;

export async function adminListVideos(f: {
  search?: string;
  categoryId?: number;
  status?: "draft" | "published";
  /** true = only videos with an uploaded file, false = only without */
  hasFile?: boolean;
  sort?: VideoSort;
  page: number;
  limit: number;
}) {
  const where: string[] = [];
  // "has file" = playable: an uploaded file OR a video link
  if (f.hasFile !== undefined)
    where.push(f.hasFile ? "(v.video_path IS NOT NULL OR v.external_url IS NOT NULL)" : "(v.video_path IS NULL AND v.external_url IS NULL)");
  const params: SqlParam[] = [];
  if (f.categoryId) {
    where.push("v.category_id = ?");
    params.push(f.categoryId);
  }
  if (f.status) {
    where.push("v.status = ?");
    params.push(f.status);
  }
  if (f.search) {
    const term = `%${f.search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    where.push("(v.title LIKE ? OR v.topic LIKE ?)");
    params.push(term, term);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [rows, totals] = await Promise.all([
    query<AdminVideoRow>(`${SELECT_VIDEO} ${whereSql} ORDER BY ${VIDEO_SORT[f.sort ?? "newest"]} LIMIT ? OFFSET ?`, [
      ...params,
      f.limit,
      (f.page - 1) * f.limit,
    ]),
    query<RowDataPacket & { total: number }>(
      `SELECT COUNT(*) AS total FROM videos v ${whereSql}`,
      params,
    ),
  ]);
  return { rows, total: Number(totals[0]?.total ?? 0) };
}

/** Video ids that exist (used to validate single-video access grants). */
export async function existingVideoIds(ids: number[]): Promise<Set<number>> {
  if (ids.length === 0) return new Set();
  const rows = await query<RowDataPacket & { id: number }>(
    `SELECT id FROM videos WHERE id IN (${ids.map(() => "?").join(",")})`,
    ids,
  );
  return new Set(rows.map((r) => r.id));
}


export async function adminFindVideo(id: number) {
  return (await query<AdminVideoRow>(`${SELECT_VIDEO} WHERE v.id = ? LIMIT 1`, [id]))[0];
}

export async function videoSlugTaken(slug: string, exceptId?: number) {
  const rows = await query<RowDataPacket & { id: number }>(
    `SELECT id FROM videos WHERE slug = ? ${exceptId ? "AND id <> ?" : ""} LIMIT 1`,
    exceptId ? [slug, exceptId] : [slug],
  );
  return rows.length > 0;
}

export interface VideoInput {
  categoryId: number;
  title: string;
  slug: string;
  description: string | null;
  topic: string | null;
  durationSec: number;
  status: "draft" | "published";
  /** undefined = leave as is; null = remove the link; object = use this link (and drop any uploaded file) */
  link?: { url: string; provider: string } | null;
}

export interface VideoFileInput {
  videoPath?: string | null;
  thumbnailPath?: string | null;
  fileSizeBytes?: number | null;
  mimeType?: string | null;
}

export async function insertVideo(v: VideoInput, files: VideoFileInput, createdBy: number, db?: PoolConnection) {
  const r = await execute(
    `INSERT INTO videos (category_id, title, slug, description, topic, duration_sec, video_path, external_url, external_provider,
                         thumbnail_path, file_size_bytes, mime_type, status, published_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${v.status === "published" ? "UTC_TIMESTAMP()" : "NULL"}, ?)`,
    [v.categoryId, v.title, v.slug, v.description, v.topic, v.durationSec, v.link ? null : (files.videoPath ?? null),
     v.link?.url ?? null, v.link?.provider ?? null,
     files.thumbnailPath ?? null, v.link ? null : (files.fileSizeBytes ?? null), v.link ? null : (files.mimeType ?? null), v.status, createdBy],
    db,
  );
  return r.insertId;
}

export async function updateVideo(id: number, v: VideoInput, files: VideoFileInput, db?: PoolConnection) {
  const sets = [
    "category_id = ?", "title = ?", "slug = ?", "description = ?", "topic = ?", "duration_sec = ?", "status = ?",
    // Set published_at the first time a video is published; keep it afterwards.
    "published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, UTC_TIMESTAMP()) ELSE published_at END",
  ];
  const params: SqlParam[] = [v.categoryId, v.title, v.slug, v.description, v.topic, v.durationSec, v.status, v.status];
  if (v.link) {
    // Switching to a link: store it and drop the uploaded file (the service deletes the file afterwards).
    sets.push("external_url = ?", "external_provider = ?", "video_path = NULL", "file_size_bytes = NULL", "mime_type = NULL");
    params.push(v.link.url, v.link.provider);
  } else {
    if (v.link === null) sets.push("external_url = NULL", "external_provider = NULL");
    if (files.videoPath !== undefined) {
      sets.push("video_path = ?", "file_size_bytes = ?", "mime_type = ?");
      params.push(files.videoPath, files.fileSizeBytes ?? null, files.mimeType ?? null);
    }
  }
  if (files.thumbnailPath !== undefined) {
    sets.push("thumbnail_path = ?");
    params.push(files.thumbnailPath);
  }
  params.push(id);
  await execute(`UPDATE videos SET ${sets.join(", ")} WHERE id = ?`, params, db);
}

export async function setVideoStatus(id: number, status: "draft" | "published") {
  await execute(
    `UPDATE videos SET status = ?,
       published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, UTC_TIMESTAMP()) ELSE published_at END
     WHERE id = ?`,
    [status, status, id],
  );
}

export async function deleteVideo(id: number, db?: PoolConnection) {
  await execute("UPDATE categories SET featured_video_id = NULL WHERE featured_video_id = ?", [id], db);
  await execute("DELETE FROM videos WHERE id = ?", [id], db);
}

export async function replaceChapters(videoId: number, chapters: { title: string; startSec: number }[], db: PoolConnection) {
  await execute("DELETE FROM video_chapters WHERE video_id = ?", [videoId], db);
  let order = 1;
  for (const ch of chapters) {
    await execute(
      "INSERT INTO video_chapters (video_id, title, start_sec, sort_order) VALUES (?, ?, ?, ?)",
      [videoId, ch.title, ch.startSec, order++],
      db,
    );
  }
}

export async function listChaptersFor(videoId: number) {
  return query<RowDataPacket & { title: string; start_sec: number }>(
    "SELECT title, start_sec FROM video_chapters WHERE video_id = ? ORDER BY sort_order, start_sec",
    [videoId],
  );
}

// ---- Dashboard -------------------------------------------------------------

export async function dashboardCounts() {
  const rows = await query<RowDataPacket & Record<string, number>>(
    `SELECT
       (SELECT COUNT(*) FROM categories) AS categories,
       (SELECT COUNT(*) FROM categories WHERE is_active = 1) AS active_categories,
       (SELECT COUNT(*) FROM videos) AS videos,
       (SELECT COUNT(*) FROM videos WHERE status = 'published') AS published,
       (SELECT COUNT(*) FROM videos WHERE status = 'draft') AS drafts,
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM users WHERE status = 'active') AS active_users`,
  );
  const r: Record<string, number | null | undefined> = rows[0] ?? {};
  return {
    categories: Number(r.categories ?? 0),
    activeCategories: Number(r.active_categories ?? 0),
    videos: Number(r.videos ?? 0),
    published: Number(r.published ?? 0),
    drafts: Number(r.drafts ?? 0),
    users: Number(r.users ?? 0),
    activeUsers: Number(r.active_users ?? 0),
  };
}

/** The biggest courses for the dashboard (top N by number of videos). */
export async function videosPerCategory(limit = 8) {
  return query<RowDataPacket & { id: number; name: string; color: string; is_active: boolean; total: number; published: number; users: number }>(
    `SELECT c.id, c.name, c.color, c.is_active,
            (SELECT COUNT(*) FROM videos v WHERE v.category_id = c.id) AS total,
            (SELECT COUNT(*) FROM videos v WHERE v.category_id = c.id AND v.status = 'published') AS published,
            (SELECT COUNT(*) FROM user_category_access a WHERE a.category_id = c.id) AS users
     FROM categories c
     ORDER BY total DESC, c.sort_order, c.name
     LIMIT ?`,
    [limit],
  );
}

export async function recentActivity(limit: number) {
  return query<RowDataPacket & {
    id: number;
    action: string;
    entity_type: string | null;
    entity_id: string | null;
    details: string | null;
    admin_name: string | null;
    created_at: Date;
  }>(
    `SELECT l.id, l.action, l.entity_type, l.entity_id, l.details, a.name AS admin_name, l.created_at
     FROM audit_logs l LEFT JOIN admins a ON a.id = l.admin_id
     WHERE l.action NOT IN ('auth.login_failed')
     ORDER BY l.created_at DESC, l.id DESC LIMIT ?`,
    [limit],
  );
}
