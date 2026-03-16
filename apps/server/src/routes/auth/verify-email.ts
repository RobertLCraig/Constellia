/**
 * Email verification routes — Phase 2.
 *
 * POST /api/v1/auth/email/send-verification — send/resend verification email
 * GET  /api/v1/auth/email/verify?token=... — verify token (link from email)
 *
 * Token stored in Redis with 24h TTL: key = email_verify:{token}  value = userId
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ok, err } from "../../lib/response.js";
import { randomBytes } from "node:crypto";
import { emailQueue } from "../../queues/index.js";
import { env } from "../../lib/env.js";

const EMAIL_VERIFY_TTL = 86_400; // 24h in seconds

function verifyTokenKey(token: string): string {
  return `email_verify:${token}`;
}

const sendSchema = z.object({
  email: z.string().email(),
});

const verifyEmailRoutes: FastifyPluginAsync = async (fastify) => {

  // ── Send / resend verification email ──────────────────────────────────────
  fastify.post(
    "/email/send-verification",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const user = await prisma.user.findUnique({
        where: { id: request.userId },
        select: { id: true, email: true, email_verified: true },
      });

      if (!user) { err(reply, "AUTH_UNAUTHORIZED", "User not found.", 401); return; }
      if (user.email_verified) {
        ok(reply, { message: "Email is already verified." });
        return;
      }

      const token = randomBytes(32).toString("hex");
      await fastify.redis.set(verifyTokenKey(token), user.id, "EX", EMAIL_VERIFY_TTL);

      const verifyUrl = `${env.APP_URL}/verify-email?token=${token}`;

      await emailQueue.add("EMAIL_SEND", {
        to: user.email,
        template: "email-verification",
        data: { verify_url: verifyUrl },
      });

      request.log.info({ event: "auth.email_verify.sent" });
      ok(reply, { message: "Verification email sent." });
    },
  );

  // ── Verify token (linked from email) ──────────────────────────────────────
  fastify.get(
    "/email/verify",
    async (request, reply) => {
      const { token } = request.query as { token?: string };
      if (!token) {
        err(reply, "VALIDATION_ERROR", "Missing token.", 422);
        return;
      }

      const key = verifyTokenKey(token);
      const userId = await fastify.redis.get(key);

      if (!userId) {
        err(reply, "EMAIL_VERIFY_INVALID", "Invalid or expired verification link.", 410);
        return;
      }

      await prisma.user.update({
        where: { id: userId },
        data: { email_verified: true },
      });

      await fastify.redis.del(key);

      request.log.info({ event: "auth.email_verified", user_id: userId });
      ok(reply, { message: "Email verified successfully." });
    },
  );
};

export default verifyEmailRoutes;
