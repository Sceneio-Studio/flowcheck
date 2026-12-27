import { z } from "zod";

/**
 * Central environment configuration. Loaded once at process start.
 * Secrets are never logged; see `redacted()` for safe diagnostics.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().default("0.0.0.0"),
  APP_URL: z.string().url().default("http://localhost:5173"),
  API_URL: z.string().url().default("http://localhost:3001"),
  SESSION_SECRET: z.string().min(16).default("dev-only-insecure-session-secret-change-me"),
  ENCRYPTION_KEY: z.string().min(16).default("dev-only-insecure-encryption-key-change-me"),
  DATABASE_URL: z.string().min(1).default("postgres://flowcheck:flowcheck@localhost:5432/flowcheck"),
  /** Empty string selects the explicit in-memory adapter for local tests. */
  REDIS_URL: z.string().default(""),
  ARTIFACT_DIR: z.string().default("./data/artifacts"),
  ARTIFACT_RETENTION_DAYS: z.coerce.number().int().min(1).default(30),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(2),
  BROWSER_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(1),
  ALLOW_PRIVATE_TARGETS: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(300),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  SMTP_FROM: z.string().default("FlowCheck <noreply@example.com>"),
  PLAYWRIGHT_BROWSERS_PATH: z.string().optional().default(""),
  CHROMIUM_EXECUTABLE_PATH: z.string().optional().default(""),
});

export type AppConfig = z.infer<typeof envSchema>;

let cached: AppConfig | undefined;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (cached && env === process.env) return cached;
  const parsed = envSchema.parse(env);
  if (env === process.env) cached = parsed;
  return parsed;
}

/** Config with secrets redacted — safe to log. */
export function redacted(config: AppConfig): Record<string, unknown> {
  return {
    ...config,
    SESSION_SECRET: "***",
    ENCRYPTION_KEY: "***",
    DATABASE_URL: config.DATABASE_URL.replace(/:\/\/[^@]+@/, "://***@"),
    SMTP_PASS: config.SMTP_PASS ? "***" : "",
  };
}
