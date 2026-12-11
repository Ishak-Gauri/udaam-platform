import { z } from "zod";

const slug = z
  .string()
  .trim()
  .min(1)
  .max(220)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid slug");

export const slugParamSchema = z.object({ slug });

export const listVideosQuerySchema = z.object({
  category: slug.optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

export const masterQuerySchema = z.object({
  videosPerCategory: z.coerce.number().int().min(0).max(50).default(12),
  category: slug.optional(),
  coursesPage: z.coerce.number().int().min(1).default(1),
  coursesPerPage: z.coerce.number().int().min(1).max(100).default(20),
});
