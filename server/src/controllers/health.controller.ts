import type { Request, Response } from "express";
import { pingDb } from "../config/db.js";
import { logger } from "../utils/logger.js";

export async function health(_req: Request, res: Response) {
  try {
    const db = await pingDb();
    return res.json({ success: true, data: { status: "ok", database: "connected", dbVersion: db.version } });
  } catch (err) {
    logger.error("Health check: database unreachable", { err: err as Error });
    return res.status(503).json({
      success: false,
      error: { code: "DB_UNAVAILABLE", message: "Database is not reachable" },
    });
  }
}
