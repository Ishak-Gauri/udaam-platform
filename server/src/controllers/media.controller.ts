import type { Request, Response } from "express";
import { z } from "zod";
import { readAdmin } from "../middleware/auth.js";
import { readMemberId } from "../middleware/member-auth.js";
import { adminFindVideo } from "../repositories/admin-catalog.repository.js";
import { canWatchVideo, findMemberById } from "../repositories/member.repository.js";
import { resolveKey } from "../storage/storage.js";
import { AppError } from "../utils/http.js";

const fileParam = z.object({ file: z.string().regex(/^[a-z0-9-]+\.(jpg|png|webp)$/) });
const idParam = z.object({ id: z.coerce.number().int().positive() });

/** Thumbnails are public (they appear on the public video library). */
export async function thumbnail(req: Request, res: Response) {
  const parsed = fileParam.safeParse(req.params);
  const abs = parsed.success ? resolveKey(`thumbnails/${parsed.data.file}`) : null;
  if (!abs) throw AppError.notFound("File not found");
  res.setHeader("Cache-Control", "public, max-age=604800, immutable");
  res.sendFile(abs, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
}

/**
 * Streams a video file. Allowed for:
 *  - any logged-in admin (to preview drafts), or
 *  - a logged-in, active member with current access to the video's course OR to this single video,
 *    if the video is published.
 * res.sendFile supports HTTP Range requests, so seeking works in the browser player.
 */
export async function stream(req: Request, res: Response) {
  const { id } = idParam.parse(req.params);
  const video = await adminFindVideo(id);
  if (!video || !video.video_path) throw AppError.notFound("Video not found");

  const admin = await readAdmin(req);
  if (!admin) {
    const memberId = readMemberId(req);
    if (!memberId) throw AppError.unauthorized("Please log in to watch this video");
    const member = await findMemberById(memberId);
    if (!member || member.status !== "active") throw AppError.unauthorized("Please log in to watch this video");
    if (video.status !== "published") throw AppError.notFound("Video not found");
    if (!(await canWatchVideo(memberId, video.id, video.category_id))) {
      throw AppError.forbidden("You don't have access to this video");
    }
  }

  const abs = resolveKey(video.video_path);
  if (!abs) throw AppError.notFound("Video not found");
  res.setHeader("Cache-Control", "private, no-store");
  res.sendFile(abs, { acceptRanges: true }, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
}
