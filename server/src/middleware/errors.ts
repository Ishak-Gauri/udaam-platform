import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { isProd } from "../config/env.js";
import { AppError } from "../utils/http.js";
import { logger } from "../utils/logger.js";

export function notFound(req: Request, _res: Response, next: NextFunction) {
  next(AppError.notFound(`Route not found: ${req.method} ${req.path}`));
}

// Express recognises error handlers by their 4 arguments, so `_next` must stay.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Some fields are invalid",
        fields: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
    });
  }

  if (err instanceof AppError) {
    return res.status(err.status).json({
      success: false,
      error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) },
    });
  }

  // Malformed JSON body from express.json()
  if (typeof err === "object" && err && "type" in err && err.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, error: { code: "BAD_JSON", message: "Invalid JSON body" } });
  }

  logger.error("Unhandled error", { method: req.method, path: req.path, err: err instanceof Error ? err : String(err) });
  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: isProd ? "Something went wrong" : err instanceof Error ? err.message : "Something went wrong",
    },
  });
}
