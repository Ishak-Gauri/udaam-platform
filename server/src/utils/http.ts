import type { Response } from "express";

/** Error with an HTTP status that is safe to show to the client. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = "ERROR",
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }

  static badRequest(message = "Bad request", details?: unknown) {
    return new AppError(400, message, "BAD_REQUEST", details);
  }
  static unauthorized(message = "Not authenticated") {
    return new AppError(401, message, "UNAUTHORIZED");
  }
  static forbidden(message = "You do not have permission to do this") {
    return new AppError(403, message, "FORBIDDEN");
  }
  static notFound(message = "Not found") {
    return new AppError(404, message, "NOT_FOUND");
  }
  static conflict(message: string) {
    return new AppError(409, message, "CONFLICT");
  }
}

/** Consistent success envelope: { success: true, data, meta? } */
export function ok<T>(res: Response, data: T, status = 200, meta?: Record<string, unknown>) {
  return res.status(status).json({ success: true, data, ...(meta ? { meta } : {}) });
}
