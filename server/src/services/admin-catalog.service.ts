import { withTransaction } from "../config/db.js";
import {
  adminFindCategory,
  adminFindVideo,
  adminListCategories,
  adminListVideos,
  categoryOptions,
  categorySlugOrNameTaken,
  dashboardCounts,
  deleteCategory,
  deleteVideo,
  insertCategory,
  insertVideo,
  nextCategorySortOrder,
  listChaptersFor,
  recentActivity,
  replaceChapters,
  firstPlayableVideoId,
  setCategoryActive,
  setCategoryFeatured,
  setVideoStatus,
  updateCategory,
  updateVideo,
  videoBelongsToCategory,
  videoSlugTaken,
  videosPerCategory,
  type AdminCategoryRow,
  type AdminVideoRow,
  type CategoryInput,
  type VideoFileInput,
  type VideoInput,
} from "../repositories/admin-catalog.repository.js";
import { writeAudit } from "../repositories/audit.repository.js";
import { countPending } from "../repositories/request.repository.js";
import * as requests from "./requests.service.js";
import { keyFor, removeKey, thumbnailUrl, videoStreamUrl } from "../storage/storage.js";
import { parseVideoLink, VIDEO_LINK_HELP } from "../utils/video-links.js";
import { AppError } from "../utils/http.js";
import type { UploadedFiles } from "../middleware/upload.js";

// ---- Mapping ----------------------------------------------------------------

function toAdminCategory(c: AdminCategoryRow) {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    color: c.color,
    description: c.description,
    heroTitle1: c.hero_title_1,
    heroTitle2: c.hero_title_2,
    heroBlurb: c.hero_blurb,
    heroLevel: c.hero_level,
    featuredVideoId: c.featured_video_id,
    isActive: c.is_active,
    sortOrder: c.sort_order,
    videoCount: Number(c.video_count),
    publishedCount: Number(c.published_count),
    memberCount: Number(c.member_count),
    updatedAt: c.updated_at,
  };
}

function toAdminVideo(v: AdminVideoRow) {
  return {
    id: v.id,
    categoryId: v.category_id,
    categoryName: v.category_name,
    categoryColor: v.category_color,
    title: v.title,
    slug: v.slug,
    description: v.description,
    topic: v.topic,
    durationSec: v.duration_sec,
    // "hasVideoFile" = can play: an uploaded file or a video link
    hasVideoFile: !!(v.video_path || v.external_url),
    source: v.external_url ? ("link" as const) : v.video_path ? ("file" as const) : null,
    externalUrl: v.external_url,
    provider: v.external_provider,
    videoUrl: v.external_url ?? videoStreamUrl(v.id, v.video_path),
    thumbnailUrl: thumbnailUrl(v.thumbnail_path),
    fileSizeBytes: v.file_size_bytes != null ? Number(v.file_size_bytes) : null,
    mimeType: v.mime_type,
    status: v.status,
    isCourseFeatured: !!Number(v.is_course_featured),
    publishedAt: v.published_at,
    createdAt: v.created_at,
    updatedAt: v.updated_at,
  };
}

// ---- Categories ------------------------------------------------------------

export async function listCategories(f: { search?: string; page: number; limit: number }) {
  const { rows, total } = await adminListCategories(f);
  return {
    items: rows.map(toAdminCategory),
    pagination: { page: f.page, limit: f.limit, total, totalPages: Math.max(1, Math.ceil(total / f.limit)) },
  };
}

export async function listCategoryOptions() {
  return (await categoryOptions()).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    color: c.color,
    isActive: c.is_active,
  }));
}

async function assertCategoryInput(c: CategoryInput, exceptId?: number) {
  if (await categorySlugOrNameTaken(c.slug, c.name, exceptId)) {
    throw AppError.conflict("A category with this name or slug already exists");
  }
  if (c.featuredVideoId && (!exceptId || !(await videoBelongsToCategory(c.featuredVideoId, exceptId)))) {
    throw AppError.badRequest("Featured video must be a video in this category");
  }
}

export async function createCategory(c: CategoryInput, adminId: number, ip?: string) {
  await assertCategoryInput({ ...c, featuredVideoId: null });
  // Display order 0 (left empty) = put the new course at the end
  const sortOrder = c.sortOrder > 0 ? c.sortOrder : await nextCategorySortOrder();
  const id = await insertCategory({ ...c, sortOrder, featuredVideoId: null }, adminId);
  await writeAudit({ adminId, action: "category.create", entityType: "category", entityId: id, details: { name: c.name }, ip });
  return toAdminCategory((await adminFindCategory(id))!);
}

export async function editCategory(id: number, c: CategoryInput, adminId: number, ip?: string) {
  if (!(await adminFindCategory(id))) throw AppError.notFound("Category not found");
  await assertCategoryInput(c, id);
  await updateCategory(id, c);
  await writeAudit({ adminId, action: "category.update", entityType: "category", entityId: id, details: { name: c.name }, ip });
  return toAdminCategory((await adminFindCategory(id))!);
}

export async function toggleCategory(id: number, active: boolean, adminId: number, ip?: string) {
  if (!(await adminFindCategory(id))) throw AppError.notFound("Category not found");
  await setCategoryActive(id, active);
  await writeAudit({ adminId, action: active ? "category.activate" : "category.deactivate", entityType: "category", entityId: id, ip });
  return toAdminCategory((await adminFindCategory(id))!);
}

/** Course page player — what is chosen now, and what the website shows if nothing is chosen. */
export async function getCourseFeatured(id: number) {
  const c = await adminFindCategory(id);
  if (!c) throw AppError.notFound("Category not found");
  const chosen = c.featured_video_id ? await adminFindVideo(c.featured_video_id) : undefined;
  const autoId = await firstPlayableVideoId(id);
  const automatic = autoId ? await adminFindVideo(autoId) : undefined;
  const chosenLive = !!chosen && chosen.status === "published" && !!(chosen.video_path || chosen.external_url);
  return {
    categoryId: id,
    video: chosen ? toAdminVideo(chosen) : null,
    automatic: automatic ? toAdminVideo(automatic) : null,
    /** The video the course page really shows right now */
    liveVideoId: chosenLive ? chosen!.id : (automatic?.id ?? null),
  };
}

/** Pick the course page video (videoId) or go back to automatic (null). */
export async function setCourseFeatured(id: number, videoId: number | null, adminId: number, ip?: string) {
  const c = await adminFindCategory(id);
  if (!c) throw AppError.notFound("Category not found");
  if (videoId) {
    const v = await adminFindVideo(videoId);
    if (!v || v.category_id !== id) throw AppError.badRequest("Featured video must be a video in this course");
    if (v.status !== "published") throw AppError.badRequest("Publish this video first — drafts are not shown on the website");
    if (!v.video_path && !v.external_url) throw AppError.badRequest("This video has no file or link yet");
  }
  await setCategoryFeatured(id, videoId);
  await writeAudit({
    adminId,
    action: "category.featured",
    entityType: "category",
    entityId: id,
    details: { name: c.name, videoId },
    ip,
  });
  return getCourseFeatured(id);
}

export async function removeCategory(id: number, adminId: number, ip?: string) {
  const c = await adminFindCategory(id);
  if (!c) throw AppError.notFound("Category not found");
  if (Number(c.video_count) > 0) {
    throw AppError.conflict(
      `This category still has ${c.video_count} video(s). Move or delete them first, or deactivate the category instead.`,
    );
  }
  await deleteCategory(id);
  await writeAudit({ adminId, action: "category.delete", entityType: "category", entityId: id, details: { name: c.name }, ip });
}

// ---- Videos ----------------------------------------------------------------

export async function listVideos(f: Parameters<typeof adminListVideos>[0]) {
  const { rows, total } = await adminListVideos(f);
  return {
    items: rows.map(toAdminVideo),
    pagination: { page: f.page, limit: f.limit, total, totalPages: Math.max(1, Math.ceil(total / f.limit)) },
  };
}

export async function getVideo(id: number) {
  const v = await adminFindVideo(id);
  if (!v) throw AppError.notFound("Video not found");
  const chapters = await listChaptersFor(id);
  return { ...toAdminVideo(v), chapters: chapters.map((c) => ({ title: c.title, startSec: c.start_sec })) };
}

function fileInputs(files: UploadedFiles): VideoFileInput {
  const out: VideoFileInput = {};
  if (files.video) {
    out.videoPath = keyFor("videos", files.video.filename);
    out.fileSizeBytes = files.video.size;
    out.mimeType = files.video.mimetype;
  }
  if (files.thumbnail) out.thumbnailPath = keyFor("thumbnails", files.thumbnail.filename);
  return out;
}

/** Remove files that were uploaded in a request that then failed. */
export async function discardUploads(files: UploadedFiles) {
  await removeKey(files.video ? keyFor("videos", files.video.filename) : null);
  await removeKey(files.thumbnail ? keyFor("thumbnails", files.thumbnail.filename) : null);
}

async function assertVideoInput(v: VideoInput, exceptId?: number) {
  if (!(await adminFindCategory(v.categoryId))) throw AppError.badRequest("Category not found");
  if (await videoSlugTaken(v.slug, exceptId)) throw AppError.conflict("Another video already uses this slug");
}

/** Turns the form's source/externalUrl into a link (or null = use the uploaded file). */
async function resolveLink(
  body: { source?: "file" | "link"; externalUrl?: string },
  files: UploadedFiles,
): Promise<VideoInput["link"]> {
  if (body.source === "link") {
    const parsed = parseVideoLink(body.externalUrl ?? "");
    if (!parsed) throw AppError.badRequest(`That link can’t be used. ${VIDEO_LINK_HELP}.`);
    // A file sent together with a link is not needed.
    if (files.video) {
      await removeKey(keyFor("videos", files.video.filename));
      delete files.video;
    }
    return { url: parsed.url, provider: parsed.provider };
  }
  if (body.source === "file") return null;
  return undefined;
}

export async function createVideo(
  v: VideoInput & { chapters: { title: string; startSec: number }[]; source?: "file" | "link"; externalUrl?: string },
  files: UploadedFiles,
  adminId: number,
  ip?: string,
) {
  await assertVideoInput(v);
  v.link = await resolveLink(v, files);
  if (v.status === "published" && !files.video && !v.link) {
    throw AppError.badRequest("Upload a video file or paste a video link before publishing, or save as draft");
  }
  const id = await withTransaction(async (conn) => {
    const newId = await insertVideo(v, fileInputs(files), adminId, conn);
    await replaceChapters(newId, v.chapters, conn);
    return newId;
  });
  await writeAudit({ adminId, action: "video.create", entityType: "video", entityId: id, details: { title: v.title }, ip });
  return getVideo(id);
}

export async function editVideo(
  id: number,
  v: VideoInput & {
    chapters: { title: string; startSec: number }[];
    removeThumbnail?: boolean;
    source?: "file" | "link";
    externalUrl?: string;
  },
  files: UploadedFiles,
  adminId: number,
  ip?: string,
) {
  const existing = await adminFindVideo(id);
  if (!existing) throw AppError.notFound("Video not found");
  await assertVideoInput(v, id);
  v.link = await resolveLink(v, files);
  const willHaveMedia =
    !!v.link || !!files.video || (v.link === undefined ? !!(existing.video_path || existing.external_url) : !!existing.video_path);
  if (v.status === "published" && !willHaveMedia) {
    throw AppError.badRequest("Upload a video file or paste a video link before publishing, or save as draft");
  }

  const input = fileInputs(files);
  if (!files.thumbnail && v.removeThumbnail) input.thumbnailPath = null;

  await withTransaction(async (conn) => {
    await updateVideo(id, v, input, conn);
    await replaceChapters(id, v.chapters, conn);
  });

  // Old files are deleted only after the database update succeeded.
  if (v.link && existing.video_path) await removeKey(existing.video_path); // switched to a link
  else if (input.videoPath !== undefined && existing.video_path !== input.videoPath) await removeKey(existing.video_path);
  if (input.thumbnailPath !== undefined && existing.thumbnail_path !== input.thumbnailPath) {
    await removeKey(existing.thumbnail_path);
  }

  await writeAudit({ adminId, action: "video.update", entityType: "video", entityId: id, details: { title: v.title }, ip });
  return getVideo(id);
}

export async function changeVideoStatus(id: number, status: "draft" | "published", adminId: number, ip?: string) {
  const v = await adminFindVideo(id);
  if (!v) throw AppError.notFound("Video not found");
  if (status === "published" && !v.video_path && !v.external_url) {
    throw AppError.badRequest("Add a video file or link before publishing");
  }
  await setVideoStatus(id, status);
  await writeAudit({ adminId, action: `video.${status === "published" ? "publish" : "unpublish"}`, entityType: "video", entityId: id, ip });
  return getVideo(id);
}

export async function removeVideo(id: number, adminId: number, ip?: string) {
  const v = await adminFindVideo(id);
  if (!v) throw AppError.notFound("Video not found");
  await withTransaction((conn) => deleteVideo(id, conn));
  await removeKey(v.video_path);
  await removeKey(v.thumbnail_path);
  await writeAudit({ adminId, action: "video.delete", entityType: "video", entityId: id, details: { title: v.title }, ip });
}

/** Publish, unpublish or delete many videos at once. Returns what happened per video. */
export async function bulkVideos(ids: number[], action: "publish" | "unpublish" | "delete", adminId: number, ip?: string) {
  const done: number[] = [];
  const skipped: { id: number; reason: string }[] = [];
  for (const id of [...new Set(ids)]) {
    try {
      if (action === "delete") await removeVideo(id, adminId, ip);
      else await changeVideoStatus(id, action === "publish" ? "published" : "draft", adminId, ip);
      done.push(id);
    } catch (err) {
      skipped.push({ id, reason: err instanceof AppError ? err.message : "Failed" });
    }
  }
  return { done: done.length, skipped };
}

// ---- Dashboard -------------------------------------------------------------

const ACTION_LABELS: Record<string, string> = {
  "auth.login": "logged in",
  "auth.logout": "logged out",
  "auth.password_reset": "reset their password",
  "auth.password_changed": "changed their password",
  "auth.profile_updated": "updated their profile",
  "auth.password_reset_requested": "asked for a password reset link",
  "category.create": "created a category",
  "category.update": "updated a category",
  "category.featured": "changed a course's featured video",
  "category.delete": "deleted a category",
  "category.activate": "activated a category",
  "category.deactivate": "deactivated a category",
  "video.create": "uploaded a video",
  "video.update": "updated a video",
  "video.delete": "deleted a video",
  "video.publish": "published a video",
  "video.unpublish": "unpublished a video",
  "user.create": "created a user",
  "user.update": "updated a user",
  "request.approve": "approved access for",
  "request.reject": "rejected a request from",
  "site.home.update": "updated the home page",
};

export async function dashboard() {
  const [counts, perCategory, recent, activity, pendingRequests, latestRequests] = await Promise.all([
    dashboardCounts(),
    videosPerCategory(8),
    adminListVideos({ page: 1, limit: 6 }),
    recentActivity(8),
    countPending(),
    requests.list({ status: "pending", page: 1, limit: 5 }),
  ]);
  return {
    counts: { ...counts, pendingRequests },
    // Top 8 courses by number of videos (the full list lives on the Courses page).
    perCategory: perCategory.map((r) => ({
      id: r.id,
      name: r.name,
      color: r.color,
      isActive: r.is_active,
      total: Number(r.total),
      published: Number(r.published),
      users: Number(r.users),
    })),
    latestRequests: latestRequests.items,
    recentVideos: recent.rows.map(toAdminVideo),
    activity: activity.map((a) => {
      let subject: string | null = null;
      try {
        const d = a.details ? (JSON.parse(a.details) as Record<string, unknown>) : null;
        subject = typeof d?.title === "string" ? d.title : typeof d?.name === "string" ? d.name : null;
      } catch {
        subject = null;
      }
      return {
        id: a.id,
        who: a.admin_name ?? "System",
        what: ACTION_LABELS[a.action] ?? a.action,
        subject,
        at: a.created_at,
      };
    }),
  };
}
