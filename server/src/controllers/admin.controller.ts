import type { Request, Response } from "express";
import { getUploadedFiles } from "../middleware/upload.js";
import * as catalog from "../services/admin-catalog.service.js";
import * as members from "../services/members.service.js";
import * as requests from "../services/requests.service.js";
import { ok } from "../utils/http.js";
import {
  approveRequestSchema,
  bulkRequestSchema,
  bulkVideoSchema,
  rejectRequestSchema,
  requestListQuery,
  categoryBodySchema,
  categoryListQuery,
  courseFeaturedSchema,
  createUserSchema,
  idParamSchema,
  statusBodySchema,
  updateUserSchema,
  userListQuery,
  videoBodySchema,
  videoListQuery,
  videoStatusSchema,
} from "../validators/admin.validators.js";

const adminId = (req: Request) => req.admin!.id;

// ---- Dashboard ----
export async function dashboard(_req: Request, res: Response) {
  return ok(res, await catalog.dashboard());
}

// ---- Categories ----
export async function listCategories(req: Request, res: Response) {
  const q = categoryListQuery.parse(req.query);
  const { items, pagination } = await catalog.listCategories(q);
  return ok(res, items, 200, { pagination });
}

export async function categoryOptions(_req: Request, res: Response) {
  return ok(res, await catalog.listCategoryOptions());
}

export async function createCategory(req: Request, res: Response) {
  const body = categoryBodySchema.parse(req.body);
  return ok(res, await catalog.createCategory(body, adminId(req), req.ip), 201);
}

export async function updateCategory(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const body = categoryBodySchema.parse(req.body);
  return ok(res, await catalog.editCategory(id, body, adminId(req), req.ip));
}

export async function setCategoryStatus(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const { isActive } = statusBodySchema.parse(req.body);
  return ok(res, await catalog.toggleCategory(id, isActive, adminId(req), req.ip));
}

export async function getCourseFeatured(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  return ok(res, await catalog.getCourseFeatured(id));
}

export async function setCourseFeatured(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const { videoId } = courseFeaturedSchema.parse(req.body);
  return ok(res, await catalog.setCourseFeatured(id, videoId, adminId(req), req.ip));
}

export async function deleteCategory(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  await catalog.removeCategory(id, adminId(req), req.ip);
  return ok(res, { deleted: true });
}

// ---- Videos ----
export async function listVideos(req: Request, res: Response) {
  const q = videoListQuery.parse(req.query);
  const { items, pagination } = await catalog.listVideos(q);
  return ok(res, items, 200, { pagination });
}

export async function getVideo(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  return ok(res, await catalog.getVideo(id));
}

export async function createVideo(req: Request, res: Response) {
  const files = getUploadedFiles(req);
  try {
    const body = videoBodySchema.parse(req.body);
    if (req.admin!.role === "editor") body.status = "draft"; // editors cannot publish
    return ok(res, await catalog.createVideo(body, files, adminId(req), req.ip), 201);
  } catch (err) {
    await catalog.discardUploads(files); // don't leave orphan files on disk
    throw err;
  }
}

export async function updateVideo(req: Request, res: Response) {
  const files = getUploadedFiles(req);
  try {
    const { id } = idParamSchema.parse(req.params);
    const body = videoBodySchema.parse(req.body);
    // Editors keep whatever status the video already has.
    if (req.admin!.role === "editor") body.status = (await catalog.getVideo(id)).status;
    return ok(res, await catalog.editVideo(id, body, files, adminId(req), req.ip));
  } catch (err) {
    await catalog.discardUploads(files);
    throw err;
  }
}

export async function setVideoStatus(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const { status } = videoStatusSchema.parse(req.body);
  return ok(res, await catalog.changeVideoStatus(id, status, adminId(req), req.ip));
}

export async function deleteVideo(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  await catalog.removeVideo(id, adminId(req), req.ip);
  return ok(res, { deleted: true });
}

// ---- Users (members) ----
export async function listUsers(req: Request, res: Response) {
  const q = userListQuery.parse(req.query);
  const { items, pagination } = await members.list(q);
  return ok(res, items, 200, { pagination });
}

export async function getUser(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  return ok(res, await members.get(id));
}

export async function createUser(req: Request, res: Response) {
  const body = createUserSchema.parse(req.body);
  return ok(res, await members.create(body, adminId(req), req.ip), 201);
}

export async function updateUser(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const body = updateUserSchema.parse(req.body);
  return ok(res, await members.update(id, body, adminId(req), req.ip));
}

export async function bulkVideos(req: Request, res: Response) {
  const { ids, action } = bulkVideoSchema.parse(req.body);
  return ok(res, await catalog.bulkVideos(ids, action, adminId(req), req.ip));
}

// ---- Access requests ----
export async function listRequests(req: Request, res: Response) {
  const q = requestListQuery.parse(req.query);
  const { items, pagination, counts } = await requests.list(q);
  return ok(res, items, 200, { pagination, counts });
}

export async function pendingRequestCount(_req: Request, res: Response) {
  return ok(res, { pending: await requests.pendingCount() });
}

export async function approveRequest(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const body = approveRequestSchema.parse(req.body);
  return ok(res, await requests.approve(id, body, adminId(req), req.ip));
}

export async function rejectRequest(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const { note } = rejectRequestSchema.parse(req.body);
  return ok(res, await requests.reject(id, note, adminId(req), req.ip));
}

export async function bulkRequests(req: Request, res: Response) {
  const { ids, action, expiresAt, note } = bulkRequestSchema.parse(req.body);
  return ok(res, await requests.bulk(ids, action, { expiresAt, note }, adminId(req), req.ip));
}
