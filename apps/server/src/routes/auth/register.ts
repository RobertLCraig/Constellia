/**
 * POST /api/v1/auth/register
 *
 * Registration requires:
 * - email + password (validated)
 * - username (unique, alphanumeric + _ -)
 * - consent checkbox (must be true — GDPR explicit consent)
 * - Optional: locale, timezone
 *
 * Passwords hashed with Argon2id.
 * Rate limited (configured via env).
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import * as argon2 from "argon2";
import { prisma } from "../../lib/prisma.js";
import { signAccessToken, generateRefreshToken, hashRefreshToken } from "../../lib/tokens.js";
import { created, err } from "../../lib/response.js";
import { hashIp } from "../../lib/logger.js";
import { env } from "../../lib/env.js";
import { addDays } from "../../lib/date.js";

const bodySchema = z.object({
  email: z.string().email(),
  username: z
    .string()
    .min(2)
    .max(32)
    .regex(/^[a-zA-Z0-9_-]+$/, "Username may only contain letters, numbers, underscores, and hyphens"),
  password: z.string().min(8).max(128),
  consent: z.literal(true, {
    errorMap: () => ({ message: "You must accept the privacy policy to register." }),
  }),
  locale: z.string().optional().default("en-GB"),
  timezone: z.string().optional().default("UTC"),
});

const registerRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post("/register", async (request, reply) => {
    const parse = bodySchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    const { email, username, password, locale, timezone } = parse.data;

    // Check for existing email or username
    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { email: email.toLowerCase() },
          { username: username.toLowerCase() },
        ],
        deleted_at: null,
      },
    });

    if (existing) {
      if (existing.email === email.toLowerCase()) {
        err(reply, "AUTH_EMAIL_TAKEN", "An account with this email address already exists.", 409);
      } else {
        err(reply, "AUTH_USERNAME_TAKEN", "That username is already in use.", 409);
      }
      return;
    }

    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        username: username.toLowerCase(),
        display_name: username,
        password_hash: passwordHash,
        consent_given_at: new Date(),
        locale,
        timezone,
        preferences: {
          create: {
            theme: "dark",
            font_family: "system",
            font_size: "medium",
            reduced_motion: false,
            notifications_enabled: true,
          },
        },
      },
      select: {
        id: true,
        username: true,
        display_name: true,
        email: true,
        locale: true,
        timezone: true,
        created_at: true,
      },
    });

    // Create session
    const refreshToken = generateRefreshToken();
    const expiresAt = addDays(new Date(), env.SESSION_TTL_DAYS);

    await prisma.session.create({
      data: {
        user_id: user.id,
        token_hash: hashRefreshToken(refreshToken),
        ip_address_hash: hashIp(request.ip),
        user_agent: request.headers["user-agent"] ?? null,
        expires_at: expiresAt,
      },
    });

    const accessToken = await signAccessToken(user.id);

    request.log.info({
      event: "auth.register",
      user_id_hash: user.id.slice(0, 8),
    });

    created(reply, {
      user: {
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        locale: user.locale,
        timezone: user.timezone,
      },
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_at: expiresAt.toISOString(),
    });
  });
};

export default registerRoute;
