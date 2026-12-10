import {
  findCategoryBySlug,
  findVideoBySlug,
  listCategories,
  listChapters,
  listVideos,
  type CategoryRow,
  type VideoRow,
} from "../repositories/catalog.repository.js";
import { thumbnailUrl, videoStreamUrl } from "../storage/storage.js";
import { AppError } from "../utils/http.js";

function toCategory(c: CategoryRow) {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    hero: {
      titleLines: [c.hero_title_1 ?? "", c.hero_title_2 ?? ""],
      blurb: c.hero_blurb,
      level: c.hero_level,
      featuredVideoSlug: c.featured_video_slug,
    },
    isActive: c.is_active,
    videoCount: Number(c.video_count),
  };
}

function toVideo(v: VideoRow) {
  return {
    id: v.id,
    title: v.title,
    slug: v.slug,
    description: v.description,
    topic: v.topic,
    durationSec: v.duration_sec,
    // Stream URL is protected: only logged-in users with access to the course can play it.
    videoUrl: videoStreamUrl(v.id, v.video_path),
    thumbnailUrl: thumbnailUrl(v.thumbnail_path),
    status: v.status,
    publishedAt: v.published_at,
    category: { id: v.category_id, slug: v.category_slug, name: v.category_name },
  };
}

export async function getCategories() {
  const rows = await listCategories({ activeOnly: true });
  return rows.map(toCategory);
}

export async function getCategory(slug: string) {
  const row = await findCategoryBySlug(slug, true);
  if (!row) throw AppError.notFound("Category not found");
  return toCategory(row);
}

export async function getVideos(filters: { category?: string; search?: string; page: number; limit: number }) {
  const { rows, total } = await listVideos({ ...filters, status: "published" });
  return {
    items: rows.map(toVideo),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    },
  };
}

export async function getVideo(slug: string) {
  const row = await findVideoBySlug(slug, true);
  if (!row) throw AppError.notFound("Video not found");
  const chapters = await listChapters(row.id);
  return {
    ...toVideo(row),
    chapters: chapters.map((c) => ({ title: c.title, start: c.start_sec })),
  };
}
