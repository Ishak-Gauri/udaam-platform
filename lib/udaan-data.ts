/**
 * Udaan video library — data from the Express API (MySQL).
 *
 * These functions run on the server (Server Components). They fetch fresh data on
 * every request, so anything an admin uploads or publishes shows up immediately.
 * Because the data is per-request, pages call them inside <Suspense>.
 * Client components may import the types and the format helpers from here.
 */
import { API_URL } from "./api";

export type CategorySlug = string;

export interface Chapter {
  title: string;
  /** Start time in seconds */
  start: number;
}

export interface Video {
  id: string;
  slug: string;
  title: string;
  category: CategorySlug;
  categoryId: number;
  categoryName: string;
  /** Small label under the title, e.g. "Career skills" */
  topic: string;
  durationSec: number;
  thumbnail?: string;
  /** Protected stream URL; only users with access to the course can play it. */
  src?: string;
  /** "file" = uploaded file (src), "link" = YouTube/Vimeo/Drive — loaded via /media/videos/:id/play */
  source?: "file" | "link";
  provider?: string;
  /** Long description (for YouTube imports: the YouTube description) */
  description?: string;
  chapters?: Chapter[];
}

export interface Category {
  id: number;
  slug: CategorySlug;
  name: string;
  /** Sentence-case heading used above the grid */
  heading: string;
  shortName: string;
  /** Published videos in this course */
  videoCount: number;
  featured: {
    videoSlug: string | null;
    titleLines: [string, string];
    blurb: string;
    level: string;
  };
}

// ---- API shapes -------------------------------------------------------------

interface ApiCategory {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  hero: { titleLines: [string, string]; blurb: string | null; level: string | null; featuredVideoSlug: string | null };
  videoCount: number;
}

interface ApiVideo {
  id: number;
  title: string;
  slug: string;
  description?: string | null;
  topic: string | null;
  durationSec: number;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  source?: "file" | "link" | null;
  provider?: string | null;
  category: { id: number; slug: string; name: string };
  chapters?: { title: string; start: number }[];
}

class DataError extends Error {}

interface ApiBody<T> {
  data: T;
  meta?: { pagination?: { page: number; limit: number; total: number; totalPages: number } };
}

/**
 * Server-side data loading. Under `npm run dev` / `npm start` (scripts/run-all.mjs) the website
 * talks to the API directly on its internal address (API_INTERNAL_URL) instead of going out
 * through the public port again; otherwise it uses the public API URL.
 */
function serverApiUrl() {
  return (process.env.API_INTERNAL_URL || API_URL).replace(/\/$/, "");
}

async function getBody<T>(path: string): Promise<ApiBody<T> | undefined> {
  let res: Response;
  try {
    res = await fetch(`${serverApiUrl()}${path}`, { cache: "no-store", headers: { Accept: "application/json" } });
  } catch {
    throw new DataError("Can't reach the video server. Please try again in a moment.");
  }
  if (res.status === 404) return undefined;
  if (!res.ok) throw new DataError(`Video server error (${res.status}). Please try again.`);
  return (await res.json()) as ApiBody<T>;
}

async function get<T>(path: string): Promise<T | undefined> {
  return (await getBody<T>(path))?.data;
}

function toCategory(c: ApiCategory): Category {
  const short = c.name.split(" ")[0] ?? c.name;
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    heading: c.name.charAt(0) + c.name.slice(1).toLowerCase(),
    shortName: short,
    videoCount: c.videoCount ?? 0,
    featured: {
      videoSlug: c.hero.featuredVideoSlug,
      titleLines: [c.hero.titleLines[0] || c.name, c.hero.titleLines[1] || ""],
      blurb: c.hero.blurb ?? c.description ?? "",
      level: c.hero.level ?? "",
    },
  };
}

function toVideo(v: ApiVideo): Video {
  return {
    id: String(v.id),
    slug: v.slug,
    title: v.title,
    category: v.category.slug,
    categoryId: v.category.id,
    categoryName: v.category.name,
    topic: v.topic ?? "",
    durationSec: v.durationSec,
    thumbnail: v.thumbnailUrl ?? undefined,
    src: v.videoUrl ?? undefined,
    source: v.source ?? undefined,
    description: v.description ?? undefined,
    provider: v.provider ?? undefined,
    chapters: v.chapters,
  };
}

// ---- Public functions -------------------------------------------------------

export async function getCategories(): Promise<Category[]> {
  return ((await get<ApiCategory[]>("/categories")) ?? []).map(toCategory);
}

export async function getCategory(slug: string): Promise<Category | undefined> {
  if (!/^[a-z0-9-]+$/.test(slug)) return undefined;
  const c = await get<ApiCategory>(`/categories/${slug}`);
  return c ? toCategory(c) : undefined;
}

export async function getVideos(category?: CategorySlug): Promise<Video[]> {
  const q = new URLSearchParams({ limit: "100" });
  if (category) q.set("category", category);
  return ((await get<ApiVideo[]>(`/videos?${q}`)) ?? []).map(toVideo);
}

/** Home page texts + featured video, managed in Admin → Home page. */
export interface HomeContent {
  featuredVideoSlug: string | null;
  /** The home video can be watched by every logged-in member (no course access needed). */
  featuredOpenToAll?: boolean;
  heroTitle: string;
  heroSubtitle: string;
  sideTitle: string;
  sideBlurb: string;
  level: string;
  footerEyebrow: string;
  footerText: string;
  showChapters: boolean;
}

const HOME_FALLBACK: HomeContent = {
  featuredVideoSlug: null,
  featuredOpenToAll: true,
  heroTitle: "A little learning. A bigger tomorrow.",
  heroSubtitle: "Expert-led videos to help you build your skills, grow your wealth and move forward.",
  sideTitle: "A clearer path forward.",
  sideBlurb: "",
  level: "",
  footerEyebrow: "LEARN IT. PUT IT INTO PRACTICE.",
  footerText: "One session. A practical next step.",
  showChapters: true,
};

export async function getHomeContent(): Promise<HomeContent> {
  try {
    return { ...HOME_FALLBACK, ...((await get<Partial<HomeContent>>("/site/home")) ?? {}) };
  } catch {
    return HOME_FALLBACK; // the page still works if this one call fails
  }
}

export interface VideoPage {
  videos: Video[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** One page of published videos (server-side paging + search, so 20,000 videos load as fast as 20). */
export async function getVideoPage(opts: {
  category?: CategorySlug;
  page?: number;
  limit?: number;
  search?: string;
}): Promise<VideoPage> {
  const limit = Math.min(Math.max(opts.limit ?? 12, 1), 100);
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const q = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (opts.category) q.set("category", opts.category);
  const search = opts.search?.trim().slice(0, 100);
  if (search) q.set("search", search);
  const body = await getBody<ApiVideo[]>(`/videos?${q}`);
  const p = body?.meta?.pagination;
  const total = p?.total ?? body?.data.length ?? 0;
  return {
    videos: (body?.data ?? []).map(toVideo),
    page,
    limit,
    total,
    totalPages: p?.totalPages ?? Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getVideo(slug: string): Promise<Video | undefined> {
  if (!/^[a-z0-9-]+$/.test(slug)) return undefined;
  const v = await get<ApiVideo>(`/videos/${slug}`);
  return v ? toVideo(v) : undefined;
}

// ---- Formatting -------------------------------------------------------------

export function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function minutes(totalSec: number): string {
  return `${Math.round(totalSec / 60)} min`;
}
