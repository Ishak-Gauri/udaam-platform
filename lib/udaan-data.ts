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
  chapters?: Chapter[];
}

export interface Category {
  id: number;
  slug: CategorySlug;
  name: string;
  /** Sentence-case heading used above the grid */
  heading: string;
  shortName: string;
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
  topic: string | null;
  durationSec: number;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  category: { id: number; slug: string; name: string };
  chapters?: { title: string; start: number }[];
}

class DataError extends Error {}

async function get<T>(path: string): Promise<T | undefined> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { cache: "no-store", headers: { Accept: "application/json" } });
  } catch {
    throw new DataError("Can't reach the video server. Please try again in a moment.");
  }
  if (res.status === 404) return undefined;
  if (!res.ok) throw new DataError(`Video server error (${res.status}). Please try again.`);
  const body = (await res.json()) as { data: T };
  return body.data;
}

function toCategory(c: ApiCategory): Category {
  const short = c.name.split(" ")[0] ?? c.name;
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    heading: c.name.charAt(0) + c.name.slice(1).toLowerCase(),
    shortName: short,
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
