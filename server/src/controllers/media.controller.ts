import type { Request, Response } from "express";
import { z } from "zod";
import { readAdmin } from "../middleware/auth.js";
import { readMemberId } from "../middleware/member-auth.js";
import { adminFindVideo } from "../repositories/admin-catalog.repository.js";
import { canWatchVideo, findMemberById } from "../repositories/member.repository.js";
import { resolveKey, videoStreamUrl } from "../storage/storage.js";
import { isHomeFeatured } from "../services/site.service.js";
import { parseVideoLink, playbackFor } from "../utils/video-links.js";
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
/** Admins always; members only if active and allowed to watch this published video. */
async function assertCanPlay(req: Request, video: NonNullable<Awaited<ReturnType<typeof adminFindVideo>>>) {
  const admin = await readAdmin(req);
  if (admin) return;
  const memberId = readMemberId(req);
  if (!memberId) throw AppError.unauthorized("Please log in to watch this video");
  const member = await findMemberById(memberId);
  if (!member || member.status !== "active") throw AppError.unauthorized("Please log in to watch this video");
  if (video.status !== "published") throw AppError.notFound("Video not found");
  // The home page video is open to every logged-in member.
  if (await isHomeFeatured(video.id)) return;
  if (!(await canWatchVideo(memberId, video.id, video.category_id))) {
    throw AppError.forbidden("You don't have access to this video");
  }
}

/**
 * GET /media/videos/:id/play?start=90 — what the player should load, after the same access check
 * as streaming. File → our stream URL. Link → a YouTube/Vimeo/Drive embed URL (starting at `start`).
 */
export async function play(req: Request, res: Response) {
  const { id } = idParam.parse(req.params);
  const start = z.coerce.number().int().min(0).max(24 * 3600).catch(0).parse(req.query.start);
  const video = await adminFindVideo(id);
  if (!video || (!video.video_path && !video.external_url)) throw AppError.notFound("Video not found");
  await assertCanPlay(req, video);
  res.setHeader("Cache-Control", "private, no-store");
  if (video.external_url) {
    const link = parseVideoLink(video.external_url);
    if (!link) throw AppError.notFound("This video link is not valid any more");
    return res.json({ success: true, data: playbackFor(link, start) });
  }
  return res.json({ success: true, data: { kind: "file", provider: "file", seekable: true, url: videoStreamUrl(video.id, video.video_path) } });
}

export async function stream(req: Request, res: Response) {
  const { id } = idParam.parse(req.params);
  const video = await adminFindVideo(id);
  if (!video || !video.video_path) throw AppError.notFound("Video not found");

  await assertCanPlay(req, video);

  const abs = resolveKey(video.video_path);
  if (!abs) throw AppError.notFound("Video not found");
  res.setHeader("Cache-Control", "private, no-store");
  res.sendFile(abs, { acceptRanges: true }, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
}
