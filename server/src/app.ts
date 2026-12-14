import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import { env, isProd } from "./config/env.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { originGuard } from "./middleware/security.js";
import { apiRouter } from "./routes/index.js";
import { logger } from "./utils/logger.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  // Trust ONE proxy hop so req.ip and rate limits use the real client IP:
  //  - production: Nginx → gateway (scripts/run-all.mjs keeps Nginx's X-Forwarded-For as it is)
  //  - `npm run dev`: the one-port gateway (it sets GATEWAY_URL and X-Forwarded-For)
  if (isProd || process.env.GATEWAY_URL) app.set("trust proxy", 1);

  app.use(
    helmet({
      // The Next.js site (another port/domain) shows our thumbnails and videos.
      crossOriginResourcePolicy: { policy: isProd ? "same-site" : "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin: env.CLIENT_ORIGINS, // only the listed sites (Next.js site, PHP site)
      credentials: true, // allow the auth cookies
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type"],
    }),
  );
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use(originGuard);

  // Minimal request log (method, path, status, time) — no bodies, no cookies.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const start = performance.now();
    res.on("finish", () => {
      logger.info(`${req.method} ${req.originalUrl.split("?")[0]} ${res.statusCode}`, {
        ms: Math.round(performance.now() - start),
      });
    });
    next();
  });

  app.use("/api/v1", apiRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
