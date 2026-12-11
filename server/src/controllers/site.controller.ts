import type { Request, Response } from "express";
import * as site from "../services/site.service.js";
import { ok } from "../utils/http.js";

/** GET /site/home — public: texts + featured video slug for the website's /videos page. */
export async function publicHome(_req: Request, res: Response) {
  res.setHeader("Cache-Control", "public, max-age=30");
  return ok(res, await site.getPublicHome());
}

/** GET /admin/site/home — settings, chosen video, what is live now, warnings. */
export async function adminHome(_req: Request, res: Response) {
  return ok(res, await site.getAdminHome());
}

/** PUT /admin/site/home — save (super_admin/admin only). */
export async function saveHome(req: Request, res: Response) {
  const body = site.homeSettingsSchema.parse(req.body);
  return ok(res, await site.saveHomeSettings(body, req.admin!.id, req.ip));
}
