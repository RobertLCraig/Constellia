/**
 * Environment variable validation.
 * The server MUST fail loudly on startup if required vars are missing.
 * Never access process.env directly elsewhere — import from this module.
 */

import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default("0.0.0.0"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  REDIS_URL: z.string().min(1, "REDIS_URL is required"),

  JWT_SECRET: z
    .string()
    .min(32, "JWT_SECRET must be at least 32 characters — generate with: openssl rand -hex 32"),
  JWT_ACCESS_TTL_MINUTES: z.coerce.number().default(15),
  SESSION_TTL_DAYS: z.coerce.number().default(30),

  AUTH_RATE_LIMIT_MAX: z.coerce.number().default(10),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60_000),

  APP_URL: z.string().url().default("http://localhost:3000"),
  APP_COMMUNITY_LABEL: z.string().default("Community"),
  SERVE_STATIC: z.coerce.boolean().default(true),

  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_PATH: z.string().default("./uploads"),
  STORAGE_BUCKET: z.string().optional(),
  STORAGE_ENDPOINT: z.string().optional(),
  STORAGE_REGION: z.string().optional(),
  STORAGE_ACCESS_KEY_ID: z.string().optional(),
  STORAGE_SECRET_ACCESS_KEY: z.string().optional(),
  STORAGE_MAX_FILE_SIZE: z.coerce.number().default(10 * 1024 * 1024), // 10MB

  EMAIL_DRIVER: z.enum(["log", "smtp", "ses", "mailgun"]).default("log"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_SECURE: z.coerce.boolean().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),

  LOG_LEVEL: z.enum(["error", "warn", "info", "debug"]).default("info"),
  LOG_DRIVER: z.enum(["json", "pretty", "silent"]).default("json"),

  ABUSE_CONTACT_EMAIL: z.string().email("ABUSE_CONTACT_EMAIL must be a valid email address"),
  PRIVACY_POLICY_URL: z.string().url("PRIVACY_POLICY_URL must be a valid URL"),

  // ── OAuth providers (all optional — enable only what you configure) ────────
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),

  MICROSOFT_CLIENT_ID: z.string().optional(),
  MICROSOFT_CLIENT_SECRET: z.string().optional(),
  MICROSOFT_TENANT_ID: z.string().default("common"),

  APPLE_CLIENT_ID: z.string().optional(),    // Service ID, e.g. com.example.app.login
  APPLE_TEAM_ID: z.string().optional(),       // 10-char Apple Developer Team ID
  APPLE_KEY_ID: z.string().optional(),        // Key ID from Apple Developer Portal
  APPLE_PRIVATE_KEY: z.string().optional(),   // ES256 PEM key (use \n for line breaks in env)

  LINKEDIN_CLIENT_ID: z.string().optional(),
  LINKEDIN_CLIENT_SECRET: z.string().optional(),

  // Voice (coturn TURN server credentials)
  TURN_URL: z.string().optional(),           // e.g. turn:turn.example.com:3478
  TURN_SECRET: z.string().optional(),        // shared HMAC secret for time-limited credentials
  TURN_TTL_SECONDS: z.coerce.number().default(3600),

  // Link unfurling
  UNFURL_MAX_RESPONSE_BYTES: z.coerce.number().default(500_000),  // 500KB cap
  UNFURL_TIMEOUT_MS: z.coerce.number().default(5_000),

  // ── Central auth server — optional external OIDC/JWT issuer (Phase 3B) ────
  EXTERNAL_AUTH_URL: z.string().url().optional(),
  EXTERNAL_AUTH_AUDIENCE: z.string().optional(),

  SENTRY_DSN: z.string().optional(),
  AUTO_UPDATE_URL: z.string().optional(),
  CSAM_API_ENDPOINT: z.string().optional(),
  CSAM_API_KEY: z.string().optional(),

  SEED_ADMIN_EMAIL: z.string().optional(),
  SEED_ADMIN_PASSWORD: z.string().optional(),
  SEED_ADMIN_USERNAME: z.string().optional(),

  // Phase 7 — admin API access
  ADMIN_SECRET: z.string().optional(), // Protect /admin/* routes
});

type Env = z.infer<typeof envSchema>;

function validateEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error("\n❌ Invalid environment configuration:\n");
    for (const issue of result.error.issues) {
      console.error(`  ${issue.path.join(".")}: ${issue.message}`);
    }
    console.error("\nCheck your .env file against .env.example\n");
    process.exit(1);
  }
  return result.data;
}

export const env = validateEnv();
export type { Env };
