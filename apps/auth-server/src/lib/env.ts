import { readFileSync } from "fs";

function req(key: string): string {
  const v = process.env[key];
  if (!v) throw new Error(`Missing required env var: ${key}`);
  return v;
}

function opt(key: string, fallback = ""): string {
  return process.env[key] ?? fallback;
}

export const env = {
  PORT: parseInt(opt("PORT", "4001"), 10),
  HOST: opt("HOST", "0.0.0.0"),
  DATABASE_URL: req("DATABASE_URL"),
  REDIS_URL: opt("REDIS_URL", "redis://localhost:6379"),

  // JWT signing — RS256 asymmetric key pair
  // Generate: openssl genrsa -out auth_private.pem 2048
  //           openssl rsa -in auth_private.pem -pubout -out auth_public.pem
  JWT_PRIVATE_KEY_PATH: req("JWT_PRIVATE_KEY_PATH"),
  JWT_PUBLIC_KEY_PATH: req("JWT_PUBLIC_KEY_PATH"),
  JWT_ISSUER: opt("JWT_ISSUER", "https://auth.constellia.app"),
  JWT_AUDIENCE: opt("JWT_AUDIENCE", "constellia"),
  JWT_ACCESS_TTL_SECONDS: parseInt(opt("JWT_ACCESS_TTL_SECONDS", "900"), 10),
  JWT_REFRESH_TTL_DAYS: parseInt(opt("JWT_REFRESH_TTL_DAYS", "30"), 10),

  // App URL (where the auth server UI lives)
  APP_URL: opt("APP_URL", "http://localhost:4001"),

  // OAuth providers (optional — omit to disable)
  GOOGLE_CLIENT_ID: opt("GOOGLE_CLIENT_ID"),
  GOOGLE_CLIENT_SECRET: opt("GOOGLE_CLIENT_SECRET"),

  MICROSOFT_CLIENT_ID: opt("MICROSOFT_CLIENT_ID"),
  MICROSOFT_CLIENT_SECRET: opt("MICROSOFT_CLIENT_SECRET"),
  MICROSOFT_TENANT_ID: opt("MICROSOFT_TENANT_ID", "common"),

  APPLE_CLIENT_ID: opt("APPLE_CLIENT_ID"),
  APPLE_TEAM_ID: opt("APPLE_TEAM_ID"),
  APPLE_KEY_ID: opt("APPLE_KEY_ID"),
  APPLE_PRIVATE_KEY: opt("APPLE_PRIVATE_KEY"),

  LINKEDIN_CLIENT_ID: opt("LINKEDIN_CLIENT_ID"),
  LINKEDIN_CLIENT_SECRET: opt("LINKEDIN_CLIENT_SECRET"),
} as const;

// Lazily loaded key material
let _privateKey: string | null = null;
let _publicKey: string | null = null;

export function getPrivateKeyPem(): string {
  if (!_privateKey) _privateKey = readFileSync(env.JWT_PRIVATE_KEY_PATH, "utf8");
  return _privateKey;
}

export function getPublicKeyPem(): string {
  if (!_publicKey) _publicKey = readFileSync(env.JWT_PUBLIC_KEY_PATH, "utf8");
  return _publicKey;
}
