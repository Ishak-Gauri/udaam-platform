import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

/**
 * File storage. Today: a local folder (server/uploads). The rest of the app only
 * stores and passes around a "key" like "videos/ab12cd.mp4", so switching to S3
 * later means re-implementing these few functions, not the video logic.
 */
export type MediaKind = "videos" | "thumbnails";

// UPLOAD_DIR is relative to the server/ folder (default server/uploads), wherever the app is started from.
const SERVER_DIR = fileURLToPath(new URL("../../", import.meta.url));
const ROOT = path.resolve(SERVER_DIR, env.UPLOAD_DIR);

export function ensureStorage() {
  for (const kind of ["videos", "thumbnails"] as const) {
    const dir = path.join(ROOT, kind);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  }
  logger.info(`Uploads folder: ${ROOT}`);
}

export function dirFor(kind: MediaKind) {
  return path.join(ROOT, kind);
}

/** Random, unguessable file name that keeps only a safe extension. */
export function safeFileName(originalName: string, allowedExt: readonly string[]) {
  const ext = path.extname(originalName).toLowerCase();
  const finalExt = allowedExt.includes(ext) ? ext : allowedExt[0];
  return `${Date.now().toString(36)}-${randomBytes(12).toString("hex")}${finalExt}`;
}

export function keyFor(kind: MediaKind, fileName: string) {
  return `${kind}/${fileName}`;
}

const KEY_RE = /^(videos|thumbnails)\/[a-z0-9-]+\.[a-z0-9]+$/;

/** Absolute path for a stored key, or null if the key is not one we created. */
export function resolveKey(key: string): string | null {
  if (!KEY_RE.test(key)) return null;
  const abs = path.resolve(ROOT, key);
  // Defence in depth: never leave the uploads folder.
  return abs.startsWith(ROOT + path.sep) ? abs : null;
}

export async function removeKey(key: string | null | undefined) {
  if (!key) return;
  const abs = resolveKey(key);
  if (!abs) return;
  try {
    await unlink(abs);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      logger.warn("Could not delete stored file", { key, err: err as Error });
    }
  }
}

/** Public URLs served by the media routes. */
export function thumbnailUrl(key: string | null) {
  if (!key) return null;
  // Imported YouTube videos keep YouTube's own thumbnail (https://i.ytimg.com/…).
  if (/^https:\/\//.test(key)) return key;
  return `${env.API_PUBLIC_URL}/api/v1/media/${key}`;
}
export function videoStreamUrl(videoId: number, key: string | null) {
  return key ? `${env.API_PUBLIC_URL}/api/v1/media/videos/${videoId}/stream` : null;
}
