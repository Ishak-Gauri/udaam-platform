import type { Request, Response } from "express";
import * as catalog from "../services/catalog.service.js";
import { ok } from "../utils/http.js";
import { listVideosQuerySchema, masterQuerySchema, slugParamSchema } from "../validators/catalog.validators.js";

export async function listCategories(_req: Request, res: Response) {
  return ok(res, await catalog.getCategories());
}

export async function getCategory(req: Request, res: Response) {
  const { slug } = slugParamSchema.parse(req.params);
  return ok(res, await catalog.getCategory(slug));
}

export async function listVideos(req: Request, res: Response) {
  const filters = listVideosQuerySchema.parse(req.query);
  const { items, pagination } = await catalog.getVideos(filters);
  return ok(res, items, 200, { pagination });
}

export async function getVideo(req: Request, res: Response) {
  const { slug } = slugParamSchema.parse(req.params);
  return ok(res, await catalog.getVideo(slug));
}

/** GET /admin (alias /master) — one call with everything a website frontend needs. Public. */
export async function master(req: Request, res: Response) {
  const q = masterQuerySchema.parse(req.query);
  res.setHeader("Cache-Control", "public, max-age=60"); // browsers/CDNs may cache for a minute
  return ok(res, await catalog.getMaster(q));
}
