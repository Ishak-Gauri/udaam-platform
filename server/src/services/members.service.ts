import { withTransaction } from "../config/db.js";
import { adminFindCategory, existingVideoIds } from "../repositories/admin-catalog.repository.js";
import { writeAudit } from "../repositories/audit.repository.js";
import {
  findMemberById,
  insertMember,
  listAccessFor,
  listMembers,
  listVideoAccessFor,
  memberExists,
  replaceAccess,
  replaceVideoAccess,
  revokeAllMemberTokens,
  toPublicMember,
  updateMember,
  updateMemberPassword,
} from "../repositories/member.repository.js";
import { hashPassword } from "../utils/crypto.js";
import { AppError } from "../utils/http.js";

type Grant = { categoryId: number; expiresAt: Date | null };
type VideoGrant = { videoId: number; expiresAt: Date | null };

async function assertVideoGrants(grants: VideoGrant[]) {
  const ids = grants.map((g) => g.videoId);
  if (new Set(ids).size !== ids.length) throw AppError.badRequest("A video is listed twice");
  const found = await existingVideoIds(ids);
  const missing = ids.filter((id) => !found.has(id));
  if (missing.length) throw AppError.badRequest(`Video(s) not found: ${missing.join(", ")}`);
}

async function assertGrants(grants: Grant[]) {
  const ids = new Set<number>();
  for (const g of grants) {
    if (ids.has(g.categoryId)) throw AppError.badRequest("A course is listed twice");
    ids.add(g.categoryId);
    if (!(await adminFindCategory(g.categoryId))) throw AppError.badRequest(`Course ${g.categoryId} not found`);
  }
}

export async function list(f: { search?: string; status?: string; categoryId?: number; page: number; limit: number }) {
  const { rows, total } = await listMembers(f);
  const ids = rows.map((r) => r.id);
  const [access, videoAccess] = await Promise.all([listAccessFor(ids), listVideoAccessFor(ids)]);
  return {
    items: rows.map((r) => toPublicMember(r, access, videoAccess)),
    pagination: { page: f.page, limit: f.limit, total, totalPages: Math.max(1, Math.ceil(total / f.limit)) },
  };
}

export async function get(id: number) {
  const m = await findMemberById(id);
  if (!m) throw AppError.notFound("User not found");
  const [access, videoAccess] = await Promise.all([listAccessFor([id]), listVideoAccessFor([id])]);
  return toPublicMember(m, access, videoAccess);
}

export async function create(
  input: {
    name: string;
    username: string;
    email: string;
    phone: string | null;
    password: string;
    courses: Grant[];
    videos: VideoGrant[];
  },
  adminId: number,
  ip?: string,
) {
  if (await memberExists(input.username, input.email)) {
    throw AppError.conflict("A user with this username or email already exists");
  }
  await assertGrants(input.courses);
  await assertVideoGrants(input.videos);
  const passwordHash = await hashPassword(input.password);

  const id = await withTransaction(async (conn) => {
    const newId = await insertMember({ ...input, passwordHash, createdBy: adminId }, conn);
    await replaceAccess(newId, input.courses, adminId, conn);
    await replaceVideoAccess(newId, input.videos, adminId, conn);
    return newId;
  });
  await writeAudit({ adminId, action: "user.create", entityType: "user", entityId: id, details: { name: input.name, courses: input.courses.length, videos: input.videos.length }, ip });
  return get(id);
}

export async function update(
  id: number,
  input: {
    name: string;
    username: string;
    email: string;
    phone: string | null;
    status: "active" | "inactive";
    password?: string;
    courses: Grant[];
    videos: VideoGrant[];
  },
  adminId: number,
  ip?: string,
) {
  const existing = await findMemberById(id);
  if (!existing) throw AppError.notFound("User not found");
  if (await memberExists(input.username, input.email, id)) {
    throw AppError.conflict("Another user already has this username or email");
  }
  await assertGrants(input.courses);
  await assertVideoGrants(input.videos);
  const newHash = input.password ? await hashPassword(input.password) : null;

  await withTransaction(async (conn) => {
    await updateMember(id, input, conn);
    await replaceAccess(id, input.courses, adminId, conn);
    await replaceVideoAccess(id, input.videos, adminId, conn);
    if (newHash) await updateMemberPassword(id, newHash, conn);
    // New password or deactivation: log the user out everywhere.
    if (newHash || input.status === "inactive") await revokeAllMemberTokens(id, conn);
  });

  await writeAudit({
    adminId,
    action: "user.update",
    entityType: "user",
    entityId: id,
    details: {
      name: input.name,
      status: input.status,
      courses: input.courses.length,
      videos: input.videos.length,
      passwordChanged: !!newHash,
    },
    ip,
  });
  return get(id);
}
