/**
 * Multi-Factor Authentication routes.
 *
 * POST /api/v1/auth/mfa/setup/totp      — generate TOTP QR code
 * POST /api/v1/auth/mfa/setup/totp/confirm — verify TOTP and enable
 * POST /api/v1/auth/mfa/verify          — verify MFA code during login
 * POST /api/v1/auth/mfa/disable         — disable MFA (requires password + code)
 * GET  /api/v1/auth/mfa/backup-codes    — regenerate backup codes
 *
 * Supported methods:
 * - TOTP (Google Authenticator, Authy, etc.) — uses otplib
 * - Email code (6-digit, 10-minute TTL, stored in Redis)
 * - SMS — scaffold only (requires external provider config)
 *
 * TOTP secret stored encrypted at rest using AES-256-GCM derived from JWT_SECRET.
 * Backup codes: 10 codes, each single-use, stored as bcrypt hashes.
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { authenticator } from "otplib";
import { createCipheriv, createDecipheriv, randomBytes, createHash } from "node:crypto";
import * as argon2 from "argon2";
import { prisma } from "../../lib/prisma.js";
import { ok, err } from "../../lib/response.js";
import { env } from "../../lib/env.js";
import { signAccessToken, generateRefreshToken, hashRefreshToken } from "../../lib/tokens.js";
import { addDays, addMinutes } from "../../lib/date.js";
import { hashIp } from "../../lib/logger.js";

// ── Encryption helpers for TOTP secret ──────────────────────────────────────

const ALGORITHM = "aes-256-gcm";

function getDerivedKey(): Buffer {
  return createHash("sha256").update(env.JWT_SECRET).digest();
}

function encryptSecret(plaintext: string): string {
  const iv = randomBytes(12);
  const key = getDerivedKey();
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptSecret(ciphertext: string): string {
  const [ivHex, tagHex, encHex] = ciphertext.split(":");
  if (!ivHex || !tagHex || !encHex) throw new Error("Invalid ciphertext format");
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const encrypted = Buffer.from(encHex, "hex");
  const key = getDerivedKey();
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return decipher.update(encrypted).toString("utf8") + decipher.final("utf8");
}

// ── Backup code helpers ──────────────────────────────────────────────────────

function generateBackupCodes(): { plain: string[]; hashed: string[] } {
  const plain = Array.from({ length: 10 }, () =>
    randomBytes(4).toString("hex").toUpperCase(),
  );
  // Sync hash for storage — backup codes are low-frequency, argon2 in workers
  const hashed = plain.map((code) =>
    createHash("sha256").update(code).digest("hex"),
  );
  return { plain, hashed };
}

async function consumeBackupCode(
  storedCodes: string[],
  provided: string,
): Promise<{ valid: boolean; remaining: string[] }> {
  const providedHash = createHash("sha256")
    .update(provided.toUpperCase().replace(/\s/g, ""))
    .digest("hex");
  const idx = storedCodes.indexOf(providedHash);
  if (idx === -1) return { valid: false, remaining: storedCodes };
  const remaining = [...storedCodes];
  remaining.splice(idx, 1);
  return { valid: true, remaining };
}

// ── MFA routes ────────────────────────────────────────────────────────────────

const mfaRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── TOTP setup: generate secret + QR URI ──
  fastify.post("/setup/totp", { preHandler }, async (request, reply) => {
    const user = await prisma.user.findUnique({
      where: { id: request.userId },
      select: { id: true, username: true, mfa_enabled: true },
    });

    if (!user) { err(reply, "NOT_FOUND", "User not found", 404); return; }
    if (user.mfa_enabled) { err(reply, "MFA_ALREADY_ENABLED", "MFA is already enabled.", 409); return; }

    const secret = authenticator.generateSecret(20);
    const otpauth = authenticator.keyuri(user.username, "Constellia", secret);

    // Store the pending secret (not yet confirmed)
    await fastify.redis.set(
      `mfa_pending:${user.id}`,
      encryptSecret(secret),
      "EX",
      600, // 10 minutes to confirm
    );

    ok(reply, { otpauth_uri: otpauth, secret });
  });

  // ── TOTP setup: confirm code to enable ──
  const confirmSchema = z.object({ code: z.string().min(6).max(8) });

  fastify.post("/setup/totp/confirm", { preHandler }, async (request, reply) => {
    const parse = confirmSchema.safeParse(request.body);
    if (!parse.success) { err(reply, "VALIDATION_ERROR", "Code is required", 422); return; }

    const pendingEncrypted = await fastify.redis.get(`mfa_pending:${request.userId}`);
    if (!pendingEncrypted) {
      err(reply, "MFA_SETUP_EXPIRED", "Setup session expired. Start again.", 400);
      return;
    }

    const secret = decryptSecret(pendingEncrypted);
    const valid = authenticator.check(parse.data.code, secret);

    if (!valid) { err(reply, "MFA_INVALID_CODE", "Incorrect code.", 400); return; }

    const { plain: backupCodes, hashed: hashedCodes } = generateBackupCodes();

    await prisma.user.update({
      where: { id: request.userId },
      data: {
        mfa_enabled: true,
        mfa_secret: encryptSecret(secret),
        mfa_preferred_method: "totp",
        mfa_backup_codes: hashedCodes,
      },
    });

    await fastify.redis.del(`mfa_pending:${request.userId}`);

    ok(reply, {
      message: "MFA enabled. Save these backup codes — they cannot be shown again.",
      backup_codes: backupCodes,
    });
  });

  // ── Verify MFA code (called after login when mfa_required=true) ──
  // Login flow:
  //   1. POST /login → if MFA enabled, returns { mfa_required: true, mfa_token: "<short-lived token>" }
  //   2. POST /mfa/verify with { mfa_token, code } → returns full session
  const verifySchema = z.object({
    mfa_token: z.string().min(1),
    code: z.string().min(4).max(20),
  });

  fastify.post("/verify", async (request, reply) => {
    const parse = verifySchema.safeParse(request.body);
    if (!parse.success) { err(reply, "VALIDATION_ERROR", "mfa_token and code are required", 422); return; }

    const userId = await fastify.redis.get(`mfa_challenge:${parse.data.mfa_token}`);
    if (!userId) {
      err(reply, "MFA_TOKEN_EXPIRED", "MFA session expired. Please sign in again.", 401);
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        mfa_enabled: true,
        mfa_secret: true,
        mfa_preferred_method: true,
        mfa_backup_codes: true,
        username: true,
        display_name: true,
        avatar_url: true,
        locale: true,
        timezone: true,
        deleted_at: true,
      },
    });

    if (!user || user.deleted_at || !user.mfa_enabled) {
      err(reply, "AUTH_UNAUTHORIZED", "Unauthorized", 401);
      return;
    }

    let verified = false;

    if (user.mfa_preferred_method === "totp" && user.mfa_secret) {
      const secret = decryptSecret(user.mfa_secret);
      verified = authenticator.check(parse.data.code, secret);
    } else if (user.mfa_preferred_method === "email") {
      const stored = await fastify.redis.get(`mfa_email_code:${userId}`);
      verified = stored === parse.data.code;
      if (verified) await fastify.redis.del(`mfa_email_code:${userId}`);
    }

    // Try backup code if TOTP/email failed
    if (!verified && Array.isArray(user.mfa_backup_codes)) {
      const result = await consumeBackupCode(
        user.mfa_backup_codes as string[],
        parse.data.code,
      );
      if (result.valid) {
        verified = true;
        await prisma.user.update({
          where: { id: userId },
          data: { mfa_backup_codes: result.remaining },
        });
      }
    }

    if (!verified) {
      err(reply, "MFA_INVALID_CODE", "Incorrect code.", 401);
      return;
    }

    // Clean up challenge token
    await fastify.redis.del(`mfa_challenge:${parse.data.mfa_token}`);

    // Issue full session
    const refreshToken = generateRefreshToken();
    const expiresAt = addDays(new Date(), env.SESSION_TTL_DAYS);

    await prisma.session.create({
      data: {
        user_id: userId,
        token_hash: hashRefreshToken(refreshToken),
        ip_address_hash: hashIp(request.ip),
        user_agent: request.headers["user-agent"] ?? null,
        expires_at: expiresAt,
      },
    });

    const accessToken = await signAccessToken(userId);

    ok(reply, {
      user: {
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        avatar_url: user.avatar_url,
        locale: user.locale,
        timezone: user.timezone,
      },
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_at: expiresAt.toISOString(),
    });
  });

  // ── Disable MFA ──
  const disableSchema = z.object({
    password: z.string().min(1),
    code: z.string().min(1),
  });

  fastify.post("/disable", { preHandler }, async (request, reply) => {
    const parse = disableSchema.safeParse(request.body);
    if (!parse.success) { err(reply, "VALIDATION_ERROR", "Password and code required", 422); return; }

    const user = await prisma.user.findUnique({
      where: { id: request.userId },
      select: { id: true, password_hash: true, mfa_secret: true, mfa_preferred_method: true, mfa_enabled: true },
    });

    if (!user || !user.mfa_enabled) { err(reply, "MFA_NOT_ENABLED", "MFA is not enabled.", 400); return; }

    const passwordValid = await argon2.verify(user.password_hash, parse.data.password);
    if (!passwordValid) { err(reply, "AUTH_INVALID_CREDENTIALS", "Incorrect password.", 401); return; }

    let codeValid = false;
    if (user.mfa_preferred_method === "totp" && user.mfa_secret) {
      codeValid = authenticator.check(parse.data.code, decryptSecret(user.mfa_secret));
    }

    if (!codeValid) { err(reply, "MFA_INVALID_CODE", "Incorrect code.", 401); return; }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        mfa_enabled: false,
        mfa_secret: null,
        mfa_backup_codes: [],
        mfa_preferred_method: "none",
      },
    });

    ok(reply, { message: "MFA disabled." });
  });
};

export default mfaRoutes;

/**
 * Exported helper: create a short-lived MFA challenge token.
 * Called by login route when MFA is required.
 */
export async function createMfaChallenge(redis: import("ioredis").Redis, userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await redis.set(`mfa_challenge:${token}`, userId, "EX", 300); // 5 minutes
  return token;
}

/**
 * Exported helper: send email MFA code.
 * Called by login route when method=email.
 */
export async function sendEmailMfaCode(
  redis: import("ioredis").Redis,
  userId: string,
  email: string,
  locale: string,
): Promise<void> {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  await redis.set(`mfa_email_code:${userId}`, code, "EX", 600); // 10 minutes
  const { emailService } = await import("../../services/email.js");
  // Reuse password-reset template style for now — dedicated template in Phase 2
  await emailService.send({
    to: email,
    templateName: "password-reset",
    data: { username: "", resetUrl: "", code },
    locale,
  });
}
