import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { execute, query } from "../config/db.js";
import { writeAudit } from "../repositories/audit.repository.js";
import { AppError } from "../utils/http.js";

/**
 * Home page (/videos) "featured session" block, edited in Admin → Website → Home page.
 *
 *  mode "manual"  → always show videoId (if it is still published)
 *  mode "latest"  → show the newest published video that has a file (updates by itself)
 * If nothing fits, the website falls back to the first course's featured video.
 */
export const homeSettingsSchema = z.object({
  mode: z.enum(["manual", "latest"]),
  videoId: z.number().int().positive().nullable(),
  heroTitle: z.string().trim().min(1).max(120),
  heroSubtitle: z.string().trim().max(240),
  sideTitle: z.string().trim().min(1).max(120),
  sideBlurb: z.string().trim().max(300),
  level: z.string().trim().max(60),
  footerEyebrow: z.string().trim().max(60),
  footerText: z.string().trim().max(120),
  showChapters: z.boolean(),
});
export type HomeSettings = z.infer<typeof homeSettingsSchema>;

export const HOME_DEFAULTS: HomeSettings = {
  mode: "manual",
  videoId: null,
  heroTitle: "A little learning. A bigger tomorrow.",
  heroSubtitle: "Expert-led videos to help you build your skills, grow your wealth and move forward.",
  sideTitle: "A clearer path forward.",
  sideBlurb: "Practical skills. A clearer direction. Your next step starts here.",
  level: "",
  footerEyebrow: "LEARN IT. PUT IT INTO PRACTICE.",
  footerText: "One session. A practical next step.",
  showChapters: true,
};

const KEY = "home_featured";

interface SettingRow extends RowDataPacket {
  value_json: string;
  updated_at: Date;
  updated_by_name: string | null;
}
interface VideoRow extends RowDataPacket {
  id: number;
  slug: string;
  title: string;
  status: "draft" | "published";
  has_file: number;
  thumbnail_path: string | null;
  duration_sec: number;
  category_name: string;
  category_active: number | boolean;
}

const VIDEO_SELECT = `SELECT v.id, v.slug, v.title, v.status, (v.video_path IS NOT NULL OR v.external_url IS NOT NULL) AS has_file, v.thumbnail_path,
  v.duration_sec, c.name AS category_name, c.is_active AS category_active
  FROM videos v JOIN categories c ON c.id = v.category_id`;

async function readRow() {
  return (
    await query<SettingRow>(
      `SELECT s.value_json, s.updated_at, a.name AS updated_by_name
       FROM site_settings s LEFT JOIN admins a ON a.id = s.updated_by WHERE s.setting_key = ? LIMIT 1`,
      [KEY],
    )
  )[0];
}

/** Saved settings merged over the defaults (so new fields always have a value). */
export async function getHomeSettings(): Promise<HomeSettings> {
  const row = await readRow();
  if (!row) return HOME_DEFAULTS;
  try {
    const parsed = homeSettingsSchema.partial().parse(JSON.parse(row.value_json));
    return { ...HOME_DEFAULTS, ...parsed };
  } catch {
    return HOME_DEFAULTS;
  }
}

const toVideoSummary = (v: VideoRow) => ({
  id: v.id,
  slug: v.slug,
  title: v.title,
  status: v.status,
  hasFile: Boolean(v.has_file),
  durationSec: v.duration_sec,
  categoryName: v.category_name,
  categoryActive: Boolean(v.category_active),
});

/** Which video the website will actually show right now for these settings. */
async function resolveVideo(s: HomeSettings) {
  if (s.mode === "manual" && s.videoId) {
    const v = (await query<VideoRow>(`${VIDEO_SELECT} WHERE v.id = ? LIMIT 1`, [s.videoId]))[0];
    if (v && v.status === "published" && v.category_active) return v;
  }
  if (s.mode === "latest") {
    const v = (
      await query<VideoRow>(
        `${VIDEO_SELECT} WHERE v.status = 'published' AND c.is_active = 1 AND (v.video_path IS NOT NULL OR v.external_url IS NOT NULL)
         ORDER BY v.published_at DESC, v.id DESC LIMIT 1`,
      )
    )[0];
    if (v) return v;
  }
  return undefined;
}

/**
 * The video at the top of /videos, decided in ONE place (website and access check use the same answer):
 * Admin → Home page choice → featured video of the first visible course → first published video.
 * This video is open to every logged-in member, whatever course access they have.
 */
export async function homeFeaturedVideo(): Promise<{ id: number; slug: string } | null> {
  const chosen = await resolveVideo(await getHomeSettings());
  if (chosen) return { id: chosen.id, slug: chosen.slug };
  const courseFeatured = (
    await query<RowDataPacket & { id: number; slug: string }>(
      `SELECT v.id, v.slug FROM categories c JOIN videos v ON v.id = c.featured_video_id
       WHERE c.is_active = 1 AND v.status = 'published'
       ORDER BY c.sort_order, c.created_at, c.id LIMIT 1`,
    )
  )[0];
  if (courseFeatured) return { id: courseFeatured.id, slug: courseFeatured.slug };
  const first = (
    await query<RowDataPacket & { id: number; slug: string }>(
      `SELECT v.id, v.slug FROM videos v JOIN categories c ON c.id = v.category_id
       WHERE v.status = 'published' AND c.is_active = 1
       ORDER BY COALESCE(v.published_at, v.created_at) ASC, v.id ASC LIMIT 1`,
    )
  )[0];
  return first ? { id: first.id, slug: first.slug } : null;
}

/** True for the home page video — every logged-in member may watch it. */
export async function isHomeFeatured(videoId: number) {
  return (await homeFeaturedVideo())?.id === videoId;
}

/** Public: what /videos shows. */
export async function getPublicHome() {
  const s = await getHomeSettings();
  const v = await homeFeaturedVideo();
  return {
    featuredVideoSlug: v?.slug ?? null,
    /** The home video is free for all logged-in members (no course access needed). */
    featuredOpenToAll: true,
    heroTitle: s.heroTitle,
    heroSubtitle: s.heroSubtitle,
    sideTitle: s.sideTitle,
    sideBlurb: s.sideBlurb,
    level: s.level,
    footerEyebrow: s.footerEyebrow,
    footerText: s.footerText,
    showChapters: s.showChapters,
  };
}

/** Admin: settings + the chosen video + what is live right now (with warnings). */
export async function getAdminHome() {
  const row = await readRow();
  const settings = await getHomeSettings();
  const selected = settings.videoId
    ? (await query<VideoRow>(`${VIDEO_SELECT} WHERE v.id = ? LIMIT 1`, [settings.videoId]))[0]
    : undefined;
  const live = await resolveVideo(settings);
  const warnings: string[] = [];
  if (settings.mode === "manual") {
    if (!settings.videoId) warnings.push("No video chosen — the website shows the first course's featured video.");
    else if (!selected) warnings.push("The chosen video was deleted. Pick another one.");
    else {
      if (selected.status !== "published") warnings.push("The chosen video is a draft, so the website can't show it. Publish it or pick another.");
      if (!selected.category_active) warnings.push("The chosen video's course is hidden on the website.");
      if (!selected.has_file) warnings.push("The chosen video has no file yet — visitors will see “Video coming soon”.");
    }
  } else if (!live) {
    warnings.push("There is no published video with a file yet.");
  }
  return {
    settings,
    defaults: HOME_DEFAULTS,
    selectedVideo: selected ? toVideoSummary(selected) : null,
    liveVideo: live ? toVideoSummary(live) : null,
    warnings,
    updatedAt: row?.updated_at ?? null,
    updatedBy: row?.updated_by_name ?? null,
  };
}

export async function saveHomeSettings(input: HomeSettings, adminId: number, ip?: string) {
  if (input.mode === "manual" && input.videoId) {
    const exists = await query<VideoRow>(`${VIDEO_SELECT} WHERE v.id = ? LIMIT 1`, [input.videoId]);
    if (!exists[0]) throw AppError.badRequest("That video doesn't exist any more.");
  }
  await execute(
    `INSERT INTO site_settings (setting_key, value_json, updated_by) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_by = VALUES(updated_by)`,
    [KEY, JSON.stringify(input), adminId],
  );
  await writeAudit({ adminId, action: "site.home.update", entityType: "site", entityId: KEY, details: { mode: input.mode, videoId: input.videoId }, ip });
  return getAdminHome();
}
