import { env } from "../config/env.js";
import {
  findCategoryBySlug,
  listVideosPerCategory,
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
    color: c.color,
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
    videoUrl: v.external_url ? null : videoStreamUrl(v.id, v.video_path),
    // "link" videos (YouTube/Vimeo/Drive) are played via GET /media/videos/:id/play — the link itself
    // is only given to members with access.
    source: v.external_url ? ("link" as const) : v.video_path ? ("file" as const) : null,
    provider: v.external_url ? v.external_provider : null,
    thumbnailUrl: thumbnailUrl(v.thumbnail_path),
    status: v.status,
    publishedAt: v.published_at,
    category: { id: v.category_id, slug: v.category_slug, name: v.category_name, color: v.category_color },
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

/**
 * Master feed for website integrations: every active course with its first N published videos,
 * totals and ready-made links — everything a website frontend needs in one call.
 */
export async function getMaster(opts: {
  videosPerCategory: number;
  category?: string;
  coursesPage: number;
  coursesPerPage: number;
}) {
  const categories = await listCategories({ activeOnly: true });
  const base = `${env.API_PUBLIC_URL}/api/v1`;
  const matching = opts.category ? categories.filter((c) => c.slug === opts.category) : categories;
  if (opts.category && matching.length === 0) throw AppError.notFound("Category not found");

  // Courses are paged so the response stays small even with hundreds of courses.
  const totalCourses = matching.length;
  const totalPages = Math.max(1, Math.ceil(totalCourses / opts.coursesPerPage));
  const chosen = matching.slice((opts.coursesPage - 1) * opts.coursesPerPage, opts.coursesPage * opts.coursesPerPage);
  const videos = await listVideosPerCategory(opts.videosPerCategory, chosen.map((c) => c.id));

  const byCategory = new Map<number, ReturnType<typeof toVideo>[]>();
  for (const v of videos) {
    const list = byCategory.get(v.category_id) ?? [];
    list.push(toVideo(v));
    byCategory.set(v.category_id, list);
  }

  const courses = chosen.map((c) => {
    const items = byCategory.get(c.id) ?? [];
    const total = Number(c.video_count);
    return {
      ...toCategory(c),
      videos: items,
      // Link to the next page of this course's videos (null when everything is already included).
      moreVideosUrl:
        total > items.length
          ? `${base}/videos?category=${encodeURIComponent(c.slug)}&page=2&limit=${opts.videosPerCategory}`
          : null,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      categories: totalCourses,
      videos: matching.reduce((n, c) => n + Number(c.video_count), 0),
    },
    // Course pages: request the next one with ?coursesPage=2
    coursesPagination: { page: opts.coursesPage, limit: opts.coursesPerPage, total: totalCourses, totalPages },
    // Ready for a navbar: ALL courses (light: name, slug, colour, count), not just this page.
    navigation: matching.map((c) => ({ name: c.name, slug: c.slug, color: c.color, videoCount: Number(c.video_count) })),
    categories: courses,
    endpoints: {
      categories: `${base}/categories`,
      category: `${base}/categories/{slug}`,
      videos: `${base}/videos?category={slug}&page={page}&limit={limit}&search={text}`,
      video: `${base}/videos/{slug}`,
    },
  };
}
