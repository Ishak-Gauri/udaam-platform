import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_ORIGIN: z.string().url().default("http://localhost:3000"),

  DB_HOST: z.string().min(1).default("127.0.0.1"),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  // XAMPP's root user has an empty password by default, so empty is allowed.
  DB_PASSWORD: z.string().default(""),
  DB_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(100).default(10),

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
  API_PUBLIC_URL: (parsed.data.API_PUBLIC_URL ?? `http://localhost:${parsed.data.PORT}`).replace(/\/$/, ""),
};
export const isProd = env.NODE_ENV === "production";
