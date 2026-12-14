import { z } from "zod";
import { passwordRule } from "./auth.validators.js";

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Slug is required")
  .max(140)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens only");

/** "" and null from forms become null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

/** Multipart forms send everything as strings. */
const boolish = z.union([z.boolean(), z.enum(["true", "false", "1", "0"])]).transform((v) => v === true || v === "true" || v === "1");

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
  search: z.string().trim().max(100).optional().transform((v) => v || undefined),
};

// ---- Categories ----
const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #2563EB")
  .transform((v) => v.toUpperCase());

export const categoryBodySchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(120),
  slug,
  color: hexColor.default("#C5A457"),
  description: optionalText(500),
  heroTitle1: optionalText(120),
  heroTitle2: optionalText(120),
  heroBlurb: optionalText(255),
  heroLevel: optionalText(80),
  featuredVideoId: z.coerce.number().int().positive().nullish().transform((v) => v ?? null),
  isActive: boolish.default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export const categoryListQuery = z.object({ ...pageQuery });

/** PUT /admin/categories/:id/featured — videoId null = automatic (first video). */
export const courseFeaturedSchema = z.object({
  videoId: z.coerce.number().int().positive().nullable(),
});

export const statusBodySchema = z.object({ isActive: z.boolean() });

// ---- Videos ----
const chapterSchema = z.object({
  title: z.string().trim().min(1).max(150),
  startSec: z.coerce.number().int().min(0).max(24 * 3600),
});

export const videoBodySchema = z.object({
  categoryId: z.coerce.number().int().positive("Choose a category"),
  title: z.string().trim().min(2, "Title is too short").max(200),
  slug,
  description: optionalText(5000),
  topic: optionalText(80),
  durationSec: z.coerce.number().int().min(0).max(24 * 3600).default(0),
  status: z.enum(["draft", "published"]).default("draft"),
  /** "file" = uploaded file, "link" = YouTube/Vimeo/Drive/direct link (sent as externalUrl) */
  source: z.enum(["file", "link"]).optional(),
  externalUrl: z.string().trim().max(500).optional(),
  /** JSON string from the form: [{ "title": "...", "startSec": 0 }] */
  chapters: z
    .string()
    .optional()
    .transform((s, ctx) => {
      if (!s) return [];
      try {
        return z.array(chapterSchema).max(50).parse(JSON.parse(s));
      } catch {
        ctx.addIssue({ code: "custom", message: "Chapters are invalid" });
        return z.NEVER;
      }
    }),
  removeThumbnail: boolish.optional(),
});

export const videoListQuery = z.object({
  ...pageQuery,
  categoryId: z.coerce.number().int().positive().optional(),
  status: z.enum(["draft", "published"]).optional(),
  hasFile: z
    .enum(["1", "0", "true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "1" || v === "true")),
  sort: z.enum(["newest", "oldest", "title", "duration"]).default("newest"),
});

export const videoStatusSchema = z.object({ status: z.enum(["draft", "published"]) });

// ---- Users (members) ----
const username = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters")
  .max(60)
  .regex(/^[a-z0-9._-]+$/, "Use letters, numbers, dot, dash or underscore");

const expiresAt = z
  .string()
  .trim()
  .nullish()
  .transform((v, ctx) => {
    if (!v) return null;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) {
      ctx.addIssue({ code: "custom", message: "Invalid expiry date" });
      return z.NEVER;
    }
    return d;
  });

/** Access to one single video. */
const videoGrantSchema = z.object({
  videoId: z.coerce.number().int().positive(),
  expiresAt,
});

const grantSchema = z.object({
  categoryId: z.coerce.number().int().positive(),
  expiresAt: z
    .string()
    .trim()
    .nullish()
    .transform((v, ctx) => {
      if (!v) return null;
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) {
        ctx.addIssue({ code: "custom", message: "Invalid expiry date" });
        return z.NEVER;
      }
      return d;
    }),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  username,
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(190),
  phone: optionalText(20),
  password: passwordRule,
  courses: z.array(grantSchema).max(500).default([]),
  videos: z.array(videoGrantSchema).max(2000).default([]),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  username,
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(190),
  phone: optionalText(20),
  status: z.enum(["active", "inactive"]),
  /** Optional: set a new password for the user. */
  password: z.union([passwordRule, z.literal("")]).optional().transform((v) => v || undefined),
  courses: z.array(grantSchema).max(500),
  videos: z.array(videoGrantSchema).max(2000).default([]),
});

export const userListQuery = z.object({
  ...pageQuery,
  status: z.enum(["active", "inactive"]).optional(),
  /** Only users with current access to this course */
  categoryId: z.coerce.number().int().positive().optional(),
});

// ---- Access requests ----
export const createRequestSchema = z
  .object({
    scope: z.enum(["video", "course"]),
    videoId: z.coerce.number().int().positive().optional(),
    categoryId: z.coerce.number().int().positive().optional(),
    message: optionalText(1000),
  })
  .refine((v) => v.videoId || v.categoryId, { message: "Choose a video or a course", path: ["videoId"] });

export const requestListQuery = z.object({
  ...pageQuery,
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
});

export const bulkRequestSchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).min(1).max(200),
  action: z.enum(["approve", "reject"]),
  expiresAt,
  note: optionalText(500),
});

export const approveRequestSchema = z.object({
  grant: z.enum(["video", "course"]),
  expiresAt,
  note: optionalText(500),
});

export const rejectRequestSchema = z.object({ note: optionalText(500) });

// ---- Bulk video actions ----
export const bulkVideoSchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).min(1).max(200),
  action: z.enum(["publish", "unpublish", "delete"]),
});
