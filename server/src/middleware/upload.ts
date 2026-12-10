import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { env } from "../config/env.js";
import { dirFor, safeFileName } from "../storage/storage.js";
import { AppError } from "../utils/http.js";

const VIDEO_TYPES: Record<string, string> = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
};
const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const VIDEO_EXT = [".mp4", ".webm", ".mov"] as const;
const IMAGE_EXT = [".jpg", ".jpeg", ".png", ".webp"] as const;

const MB = 1024 * 1024;

const storage = multer.diskStorage({
  destination: (_req, file, cb) => cb(null, dirFor(file.fieldname === "video" ? "videos" : "thumbnails")),
  filename: (_req, file, cb) => {
    const isVideo = file.fieldname === "video";
    const ext = (isVideo ? VIDEO_TYPES : IMAGE_TYPES)[file.mimetype];
    cb(null, safeFileName(`x${ext ?? ""}`, isVideo ? VIDEO_EXT : IMAGE_EXT));
  },
});

const uploader = multer({
  storage,
  limits: {
    fileSize: env.MAX_VIDEO_MB * MB, // per file; thumbnails are checked separately below
    files: 2,
    fields: 20,
  },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname === "video" && VIDEO_TYPES[file.mimetype]) return cb(null, true);
    if (file.fieldname === "thumbnail" && IMAGE_TYPES[file.mimetype]) return cb(null, true);
    cb(
      AppError.badRequest(
        file.fieldname === "video"
          ? "Video must be MP4, WebM or MOV"
          : file.fieldname === "thumbnail"
            ? "Thumbnail must be JPG, PNG or WebP"
            : `Unexpected file field "${file.fieldname}"`,
      ),
    );
  },
}).fields([
  { name: "video", maxCount: 1 },
  { name: "thumbnail", maxCount: 1 },
]);

export interface UploadedFiles {
  video?: Express.Multer.File;
  thumbnail?: Express.Multer.File;
}

export function getUploadedFiles(req: Request): UploadedFiles {
  const files = req.files as Record<string, Express.Multer.File[] | undefined> | undefined;
  return { video: files?.video?.[0], thumbnail: files?.thumbnail?.[0] };
}

/** Parses multipart/form-data with `video` and `thumbnail` files plus text fields. */
export function videoUpload(req: Request, res: Response, next: NextFunction) {
  uploader(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? `File is too large (max ${env.MAX_VIDEO_MB} MB for video)`
          : `Upload error: ${err.message}`;
      return next(AppError.badRequest(message));
    }
    if (err) return next(err);

    const { thumbnail } = getUploadedFiles(req);
    if (thumbnail && thumbnail.size > env.MAX_IMAGE_MB * MB) {
      return next(AppError.badRequest(`Thumbnail is too large (max ${env.MAX_IMAGE_MB} MB)`));
    }
    next();
  });
}
