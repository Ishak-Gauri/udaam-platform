import type { RowDataPacket } from "mysql2/promise";
import { query, type SqlParam } from "../config/db.js";

export interface CategoryRow extends RowDataPacket {
  id: number;
  name: string;
  slug: string;
  color: string;
  description: string | null;
  hero_title_1: string | null;
  hero_title_2: string | null;
  hero_blurb: string | null;
  hero_level: string | null;
  featured_video_slug: string | null;
  is_active: boolean;
  sort_order: number;
  video_count: number;
}

export interface VideoRow extends RowDataPacket {
  id: number;
  title: string;
  slug: string;
  description: string | null;
  topic: string | null;
  duration_sec: number;
  video_path: string | null;
  external_url: string | null;
  external_provider: string | null;
  thumbnail_path: string | null;
  status: "draft" | "published";
  published_at: Date | null;
  category_id: number;
  category_slug: string;
  category_name: string;
  category_color: string;
}

export interface ChapterRow extends RowDataPacket {
  title: string;
  start_sec: number;
}

/** Categories with their number of published videos. */
export async function listCategories(opts: { activeOnly: boolean }): Promise<CategoryRow[]> {
  // Sub-selects instead of GROUP BY so it runs under ONLY_FULL_GROUP_BY on MySQL 8 too.
  return query<CategoryRow>(
    `SELECT c.id, c.name, c.slug, c.color, c.description, c.hero_title_1, c.hero_title_2, c.hero_blurb,
            c.hero_level, fv.slug AS featured_video_slug, c.is_active, c.sort_order,
            (SELECT COUNT(*) FROM videos v WHERE v.category_id = c.id AND v.status = 'published') AS video_count
     FROM categories c
     LEFT JOIN videos fv ON fv.id = c.featured_video_id
     ${opts.activeOnly ? "WHERE c.is_active = 1" : ""}
     ORDER BY c.sort_order, c.created_at, c.id`,
  );
}

export async function findCategoryBySlug(slug: string, activeOnly: boolean) {
  const rows = await query<CategoryRow>(
    `SELECT c.id, c.name, c.slug, c.color, c.description, c.hero_title_1, c.hero_title_2, c.hero_blurb,
            c.hero_level, fv.slug AS featured_video_slug, c.is_active, c.sort_order,
            (SELECT COUNT(*) FROM videos v WHERE v.category_id = c.id AND v.status = 'published') AS video_count
     FROM categories c
     LEFT JOIN videos fv ON fv.id = c.featured_video_id
     WHERE c.slug = ? ${activeOnly ? "AND c.is_active = 1" : ""}
     LIMIT 1`,
    [slug],
  );
  return rows[0];
}

export interface VideoFilters {
  category?: string;
  search?: string;
  status?: "draft" | "published";
  page: number;
  limit: number;
}

function videoWhere(f: VideoFilters): { sql: string; params: SqlParam[] } {
  const clauses: string[] = ["c.is_active = 1"];
  const params: SqlParam[] = [];
  if (f.status) {
    clauses.push("v.status = ?");
    params.push(f.status);
  }
  if (f.category) {
    clauses.push("c.slug = ?");
    params.push(f.category);
  }
  if (f.search) {
    // Escape LIKE wildcards in user input, then search title and topic.
    const term = `%${f.search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    clauses.push("(v.title LIKE ? OR v.topic LIKE ?)");
    params.push(term, term);
  }
  return { sql: `WHERE ${clauses.join(" AND ")}`, params };
}

export async function listVideos(f: VideoFilters): Promise<{ rows: VideoRow[]; total: number }> {
  const where = videoWhere(f);
  const offset = (f.page - 1) * f.limit;

  const [rows, totals] = await Promise.all([
    query<VideoRow>(
      `SELECT v.id, v.title, v.slug, v.description, v.topic, v.duration_sec, v.video_path, v.external_url, v.external_provider,
              v.thumbnail_path, v.status, v.published_at, c.id AS category_id, c.slug AS category_slug, c.name AS category_name, c.color AS category_color
       FROM videos v
       JOIN categories c ON c.id = v.category_id
       ${where.sql}
       ORDER BY COALESCE(v.published_at, v.created_at) ASC, v.id ASC
       LIMIT ? OFFSET ?`,
      [...where.params, f.limit, offset],
    ),
    query<RowDataPacket & { total: number }>(
      `SELECT COUNT(*) AS total FROM videos v JOIN categories c ON c.id = v.category_id ${where.sql}`,
      where.params,
    ),
  ]);

  return { rows, total: Number(totals[0]?.total ?? 0) };
}

export async function findVideoBySlug(slug: string, publishedOnly: boolean) {
  const rows = await query<VideoRow>(
    `SELECT v.id, v.title, v.slug, v.description, v.topic, v.duration_sec, v.video_path, v.external_url, v.external_provider,
            v.thumbnail_path, v.status, v.published_at, c.id AS category_id, c.slug AS category_slug, c.name AS category_name, c.color AS category_color
     FROM videos v
     JOIN categories c ON c.id = v.category_id
     WHERE v.slug = ? ${publishedOnly ? "AND v.status = 'published' AND c.is_active = 1" : ""}
     LIMIT 1`,
    [slug],
  );
  return rows[0];
}

export async function listChapters(videoId: number): Promise<ChapterRow[]> {
  return query<ChapterRow>(
    "SELECT title, start_sec FROM video_chapters WHERE video_id = ? ORDER BY sort_order, start_sec",
    [videoId],
  );
}

/**
 * Published videos of every active course, at most `perCategory` per course, in one query.
 * Uses ROW_NUMBER() (MariaDB 10.2+ / MySQL 8+) so it stays one round-trip even with many courses.
 */
export async function listVideosPerCategory(perCategory: number, categoryIds: number[]): Promise<VideoRow[]> {
  if (categoryIds.length === 0 || perCategory === 0) return [];
  return query<VideoRow>(
    `SELECT id, title, slug, description, topic, duration_sec, video_path, external_url, external_provider, thumbnail_path, status, published_at,
            category_id, category_slug, category_name, category_color
     FROM (
       SELECT v.id, v.title, v.slug, v.description, v.topic, v.duration_sec, v.video_path, v.external_url, v.external_provider, v.thumbnail_path,
              v.status, v.published_at, c.id AS category_id, c.slug AS category_slug, c.name AS category_name,
              c.color AS category_color,
              ROW_NUMBER() OVER (PARTITION BY v.category_id ORDER BY COALESCE(v.published_at, v.created_at), v.id) AS rn
       FROM videos v
       JOIN categories c ON c.id = v.category_id
       WHERE v.status = 'published' AND c.is_active = 1
         AND v.category_id IN (${categoryIds.map(() => "?").join(",")})
     ) ranked
     WHERE rn <= ?
     ORDER BY category_id, rn`,
    [...categoryIds, perCategory],
  );
}
