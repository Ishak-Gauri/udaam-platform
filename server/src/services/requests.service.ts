import { withTransaction } from "../config/db.js";
import { adminFindCategory, adminFindVideo } from "../repositories/admin-catalog.repository.js";
import { writeAudit } from "../repositories/audit.repository.js";
import { canWatchVideo, findMemberById, hasCategoryAccess } from "../repositories/member.repository.js";
import {
  countByStatus,
  countPending,
  findPendingDuplicate,
  findRequest,
  insertRequest,
  listRequests,
  listRequestsForUser,
  markHandled,
  upsertCourseGrant,
  upsertVideoGrant,
  type RequestRow,
  type RequestScope,
  type RequestStatus,
} from "../repositories/request.repository.js";
import { logger } from "../utils/logger.js";
import { AppError } from "../utils/http.js";

function toRequest(r: RequestRow) {
  return {
    id: r.id,
    user: { id: r.user_id, name: r.user_name, username: r.user_username, email: r.user_email, phone: r.user_phone },
    scope: r.scope,
    video: r.video_id ? { id: r.video_id, title: r.video_title ?? "(deleted video)" } : null,
    course: { id: r.category_id, name: r.category_name, color: r.category_color },
    message: r.message,
    status: r.status,
    grantedScope: r.granted_scope,
    adminNote: r.admin_note,
    handledBy: r.handled_by_name,
    handledAt: r.handled_at,
    createdAt: r.created_at,
  };
}

// ---- Website user side ------------------------------------------------------

export async function createRequest(
  userId: number,
  input: { scope: RequestScope; videoId?: number; categoryId?: number; message: string | null },
) {
  const user = await findMemberById(userId);
  if (!user || user.status !== "active") throw AppError.unauthorized();

  let categoryId: number;
  let videoId: number | null = null;
  let label: string;

  if (input.videoId) {
    const v = await adminFindVideo(input.videoId);
    if (!v || v.status !== "published") throw AppError.notFound("Video not found");
    categoryId = v.category_id;
    videoId = v.id;
    label = v.title;
    if (input.scope === "video" && (await canWatchVideo(userId, v.id, v.category_id))) {
      throw AppError.conflict("You already have access to this video");
    }
  } else if (input.categoryId) {
    const c = await adminFindCategory(input.categoryId);
    if (!c || !c.is_active) throw AppError.notFound("Course not found");
    categoryId = c.id;
    label = c.name;
  } else {
    throw AppError.badRequest("Choose a video or a course");
  }

  if (input.scope === "course" && (await hasCategoryAccess(userId, categoryId))) {
    throw AppError.conflict("You already have access to this whole course");
  }
  // A course request is about the course, not one video.
  const storedVideoId = input.scope === "video" ? videoId : null;
  if (await findPendingDuplicate(userId, input.scope, storedVideoId, categoryId)) {
    throw AppError.conflict("You've already requested this. We'll get back to you soon.");
  }

  const id = await insertRequest({ userId, scope: input.scope, videoId: storedVideoId, categoryId, message: input.message });
  // Email notification can be added here once SMTP details are available.
  logger.info("New access request", { requestId: id, userId, scope: input.scope, item: label });
  return { id, status: "pending" as const };
}

export async function myRequests(userId: number) {
  return (await listRequestsForUser(userId)).map((r) => ({
    id: r.id,
    scope: r.scope,
    videoId: r.video_id,
    categoryId: r.category_id,
    title: r.scope === "video" ? r.video_title : r.category_name,
    status: r.status,
    adminNote: r.admin_note,
    createdAt: r.created_at,
  }));
}

// ---- Admin side -------------------------------------------------------------

export async function list(f: { status?: RequestStatus; search?: string; categoryId?: number; page: number; limit: number }) {
  const [{ rows, total }, counts] = await Promise.all([listRequests(f), countByStatus(f.categoryId)]);
  return {
    items: rows.map(toRequest),
    pagination: { page: f.page, limit: f.limit, total, totalPages: Math.max(1, Math.ceil(total / f.limit)) },
    counts,
  };
}

export async function pendingCount() {
  return countPending();
}

/**
 * Approve: grant access and close the request in one transaction.
 * The admin may grant less or more than asked (e.g. just the video instead of the course).
 */
export async function approve(
  id: number,
  input: { grant: RequestScope; expiresAt: Date | null; note: string | null },
  adminId: number,
  ip?: string,
) {
  const result = await withTransaction(async (conn) => {
    const r = await findRequest(id, conn);
    if (!r) throw AppError.notFound("Request not found");
    if (r.status !== "pending") throw AppError.conflict(`This request was already ${r.status}`);

    if (input.grant === "video") {
      if (!r.video_id) throw AppError.badRequest("This request is for a whole course; there is no single video to grant");
      await upsertVideoGrant(r.user_id, r.video_id, input.expiresAt, adminId, conn);
    } else {
      await upsertCourseGrant(r.user_id, r.category_id, input.expiresAt, adminId, conn);
    }
    await markHandled(id, "approved", input.grant, input.note, adminId, conn);
    return r;
  });

  await writeAudit({
    adminId,
    action: "request.approve",
    entityType: "access_request",
    entityId: id,
    details: { name: result.user_name, title: input.grant === "video" ? result.video_title : result.category_name },
    ip,
  });
  return toRequest((await findRequest(id))!);
}

export async function reject(id: number, note: string | null, adminId: number, ip?: string) {
  const r = await withTransaction(async (conn) => {
    const row = await findRequest(id, conn);
    if (!row) throw AppError.notFound("Request not found");
    if (row.status !== "pending") throw AppError.conflict(`This request was already ${row.status}`);
    await markHandled(id, "rejected", null, note, adminId, conn);
    return row;
  });
  await writeAudit({
    adminId,
    action: "request.reject",
    entityType: "access_request",
    entityId: id,
    details: { name: r.user_name, title: r.video_title ?? r.category_name },
    ip,
  });
  return toRequest((await findRequest(id))!);
}

/**
 * Approve or reject many requests at once. Approve gives each user what they asked for
 * (single video, or whole course when the video no longer exists).
 */
export async function bulk(
  ids: number[],
  action: "approve" | "reject",
  opts: { expiresAt: Date | null; note: string | null },
  adminId: number,
  ip?: string,
) {
  let done = 0;
  const skipped: { id: number; reason: string }[] = [];
  for (const id of [...new Set(ids)]) {
    try {
      if (action === "reject") {
        await reject(id, opts.note, adminId, ip);
      } else {
        const r = await findRequest(id);
        if (!r) throw AppError.notFound("Request not found");
        const grant = r.scope === "video" && r.video_id ? "video" : "course";
        await approve(id, { grant, expiresAt: opts.expiresAt, note: opts.note }, adminId, ip);
      }
      done++;
    } catch (err) {
      skipped.push({ id, reason: err instanceof AppError ? err.message : "Failed" });
    }
  }
  return { done, skipped };
}
