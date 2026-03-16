/**
 * Password reset flow.
 *
 * POST /api/v1/auth/password-reset/request  — send reset email
 * POST /api/v1/auth/password-reset/confirm  — set new password
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import * as argon2 from "argon2";
import { randomBytes } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { ok, err } from "../../lib/response.js";
import { addMinutes } from "../../lib/date.js";
import { env } from "../../lib/env.js";

// Tokens stored in Redis with 30-minute TTL
// Key format: password_reset:{token} → user_id
const RESET_TOKEN_TTL_MINUTES = 30;

const requestSchema = z.object({
  email: z.string().email(),
});

const confirmSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8).max(128),
});

const passwordResetRoute: FastifyPluginAsync = async (fastify) => {
  // Request reset
  fastify.post("/password-reset/request", async (request, reply) => {
    const parse = requestSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", "Invalid email address", 422);
      return;
    }

    const user = await prisma.user.findFirst({
      where: { email: parse.data.email.toLowerCase(), deleted_at: null },
    });

    // Always return success to prevent email enumeration
    if (user) {
      const token = randomBytes(32).toString("hex");
      const expiresAt = addMinutes(new Date(), RESET_TOKEN_TTL_MINUTES);

      // Store in Redis: password_reset:{token} → user_id, TTL 30 min
      await fastify.redis.set(
        `password_reset:${token}`,
        user.id,
        "EX",
        RESET_TOKEN_TTL_MINUTES * 60,
      );

      // Send password reset email
      const resetUrl = `${env.APP_URL}/reset-password?token=${token}`;
      void (await import("../../services/email.js")).emailService.send({
        to: user.email,
        templateName: "password-reset",
        data: {
          username: user.display_name,
          resetUrl,
        },
        locale: user.locale,
      });

      request.log.info({
        event: "auth.password_reset.request",
        expires_at: expiresAt.toISOString(),
      });
    }

    ok(reply, {
      message:
        "If that email address is registered, you will receive a reset link shortly.",
    });
  });

  // Confirm reset
  fastify.post("/password-reset/confirm", async (request, reply) => {
    const parse = confirmSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    const userId = await fastify.redis.get(`password_reset:${parse.data.token}`);
    if (!userId) {
      err(reply, "AUTH_TOKEN_EXPIRED", "This reset link has expired. Please request a new one.", 400);
      return;
    }

    const passwordHash = await argon2.hash(parse.data.password, { type: argon2.argon2id });

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { password_hash: passwordHash },
      }),
      // Revoke all sessions for security
      prisma.session.deleteMany({ where: { user_id: userId } }),
    ]);

    // Delete the used token
    await fastify.redis.del(`password_reset:${parse.data.token}`);

    request.log.info({ event: "auth.password_reset.complete" });

    ok(reply, {
      message: "Your password has been updated. You can now sign in.",
    });
  });
};

export default passwordResetRoute;

// Extend Fastify types for redis decorator
declare module "fastify" {
  interface FastifyInstance {
    redis: import("ioredis").Redis;
  }
}
