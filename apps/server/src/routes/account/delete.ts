/**
 * DELETE /api/v1/account
 *
 * Triggers the GDPR anonymisation pipeline.
 *
 * Anonymisation process:
 * 1. PII replaced with anonymised placeholders
 * 2. Message content replaced with [deleted]
 * 3. All sessions revoked
 * 4. Guild memberships removed
 * 5. deleted_at set — hard delete after 30 days (handled by cleanup job)
 *
 * Password required for confirmation.
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import * as argon2 from "argon2";
import { createHash } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { ok, err } from "../../lib/response.js";

const bodySchema = z.object({
  password: z.string().min(1),
});

const deleteAccountRoute: FastifyPluginAsync = async (fastify) => {
  fastify.delete(
    "/",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const parse = bodySchema.safeParse(request.body);
      if (!parse.success) {
        err(reply, "VALIDATION_ERROR", "Password is required to confirm account deletion.", 422);
        return;
      }

      const user = await prisma.user.findUnique({
        where: { id: request.userId },
        select: { id: true, password_hash: true },
      });

      if (!user) {
        err(reply, "NOT_FOUND", "Account not found.", 404);
        return;
      }

      let passwordValid = false;
      try {
        passwordValid = await argon2.verify(user.password_hash, parse.data.password);
      } catch {
        // treat as invalid
      }

      if (!passwordValid) {
        err(reply, "AUTH_INVALID_CREDENTIALS", "Incorrect password.", 401);
        return;
      }

      // Anonymisation pipeline — runs in a transaction
      const anonymisedEmail = `deleted-${createHash("sha256").update(user.id).digest("hex").slice(0, 16)}@erased.invalid`;

      await prisma.$transaction([
        // Anonymise PII fields
        prisma.user.update({
          where: { id: user.id },
          data: {
            email: anonymisedEmail,
            username: `deleted_${user.id.slice(0, 8)}`,
            display_name: "[deleted]",
            avatar_url: null,
            password_hash: "ERASED",
            locale: "en-GB",
            timezone: "UTC",
            deleted_at: new Date(),
          },
        }),
        // Revoke all sessions
        prisma.session.deleteMany({ where: { user_id: user.id } }),
        // Anonymise messages (content → [deleted], author_id preserved for now)
        // Note: author_id is nulled for Right to Erasure — preserves conversation structure
        prisma.message.updateMany({
          where: { author_id: user.id, deleted_at: null },
          data: { content: "[deleted]", author_id: null },
        }),
        // Remove from communities
        prisma.communityMember.updateMany({
          where: { user_id: user.id },
          data: { deleted_at: new Date() },
        }),
        // Null reporter_id on content reports
        prisma.contentReport.updateMany({
          where: { reporter_id: user.id },
          data: { reporter_id: null },
        }),
      ]);

      request.log.info({ event: "account.deleted" });

      ok(reply, {
        message:
          "Your account has been anonymised. All personal data has been removed from our systems.",
      });
    },
  );
};

export default deleteAccountRoute;
