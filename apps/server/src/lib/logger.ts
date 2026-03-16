/**
 * Structured logger.
 *
 * Rules:
 * - Every log line is machine-readable JSON in production
 * - Required fields: timestamp, level, request_id, event, duration_ms
 * - NEVER log: passwords, tokens, email, username, full IPs, message content
 * - IP addresses logged as SHA-256 hash only
 */

import pino from "pino";
import { env } from "./env.js";
import { createHash } from "node:crypto";

export const logger = pino({
  level: env.LOG_LEVEL,
  transport:
    env.LOG_DRIVER === "pretty"
      ? { target: "pino-pretty", options: { colorize: true, translateTime: "SYS:standard" } }
      : env.LOG_DRIVER === "silent"
        ? { target: "pino/file", options: { destination: "/dev/null" } }
        : undefined,
  formatters: {
    level: (label) => ({ level: label }),
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  // Never log PII fields at any level
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "body.password",
      "body.email",
      "body.token",
    ],
    censor: "[REDACTED]",
  },
});

/**
 * Hash a user ID (or any identifier) for safe logging.
 * One-way — cannot be reversed to reveal the original value.
 */
export function hashForLog(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

/**
 * Hash an IP address for safe logging.
 * Full SHA-256 — never log raw IPs.
 */
export function hashIp(ip: string): string {
  return createHash("sha256").update(ip).digest("hex");
}
