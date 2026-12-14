import { z } from "zod";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Load server/.env when the app is started WITHOUT --env-file (npm scripts run from the project
// root, cPanel "Setup Node.js App", `node server/dist/server.js`, …). The path is relative to this
// file (server/src/config → server/.env; same from server/dist/config), not to the current folder.
// Needs Node 20.12+ (process.loadEnvFile). Keep the same values in only one place (.env OR cPanel variables).
const envFile = fileURLToPath(new URL("../../.env", import.meta.url));
const loadEnvFile = (process as unknown as { loadEnvFile?: (path: string) => void }).loadEnvFile;
if (existsSync(envFile) && typeof loadEnvFile === "function") {
  try {
    loadEnvFile(envFile);
  } catch {
    /* unreadable .env: fall back to the process environment */
  }
}

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  // Sites allowed to call this API with cookies. Comma-separated, first one is the main
  // site (used in reset-password links). Example: http://localhost:3000,http://localhost
  CLIENT_ORIGIN: z
    .string()
    .default("http://localhost:3000")
    .transform((v) => v.split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean))
    .pipe(z.array(z.string().url()).min(1)),

  DB_HOST: z.string().min(1).default("127.0.0.1"),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  // XAMPP's root user has an empty password by default, so empty is allowed.
  DB_PASSWORD: z.string().default(""),
  DB_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(100).default(10),
  // TLS to MySQL. off = local XAMPP (default) · on = TLS with a trusted certificate
  // · no-verify = TLS, certificate not checked (shared hosting with a self-signed cert).
  // Needed when the server answers "sha256_password ... needs the server's RSA public key".
  DB_SSL: z.enum(["off", "on", "no-verify"]).default("off"),

  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  ACCESS_TOKEN_TTL_MIN: z.coerce.number().int().min(1).max(120).default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  PASSWORD_RESET_TTL_MIN: z.coerce.number().int().min(5).max(240).default(30),

  // Public base URL of this API, used to build media links (thumbnails, video streams).
  API_PUBLIC_URL: z.string().url().optional(),
  // Folder (relative to server/) where uploaded files are stored.
  UPLOAD_DIR: z.string().min(1).default("uploads"),
  MAX_VIDEO_MB: z.coerce.number().int().min(1).max(10240).default(1024),
  MAX_IMAGE_MB: z.coerce.number().int().min(1).max(50).default(5),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  // Print which variables are wrong (names and messages only, never values).
  console.error("Invalid environment configuration in server/.env:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = {
  ...parsed.data,
  /** All allowed site origins (Next.js site, PHP site, …). */
  CLIENT_ORIGINS: parsed.data.CLIENT_ORIGIN,
  /** Main site, used for links in emails. */
  CLIENT_ORIGIN: parsed.data.CLIENT_ORIGIN[0]!,
  API_PUBLIC_URL: (parsed.data.API_PUBLIC_URL ?? `http://localhost:${parsed.data.PORT}`).replace(/\/$/, ""),
};
export const isProd = env.NODE_ENV === "production";

/** mysql2 `ssl` option from DB_SSL (undefined = plain connection). */
export function dbSslOption(): { rejectUnauthorized: boolean } | undefined {
  if (env.DB_SSL === "on") return { rejectUnauthorized: true };
  if (env.DB_SSL === "no-verify") return { rejectUnauthorized: false };
  return undefined;
}
