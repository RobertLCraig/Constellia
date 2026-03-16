/**
 * POST /api/v1/channels/:channelId/messages/:messageId/report
 *
 * Content reporting — ABUSE_CONTACT_EMAIL is notified via email queue.
 * Reporters remain pseudonymous to the target community; reporter_id
 * is stored for de-duplication and nulled on account deletion (GDPR).
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, PermissionError } from "../../lib/permissions.js";
import { ok, err, forbidden, notFound } from "../../lib/response.js";
import { emailQueue } from "../../queues/index.js";
import { env } from "../../lib/env.js";

const reportSchema = z.object({
  reason: z
    .string()
    .min(1)
    .max(500)
    .describe("Human-readable reason (spam, harassment, CSAM, etc.)"),
});

const reportRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post(
    "/:channelId/messages/:messageId/report",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const { channelId, messageId } = request.params as {
        channelId: string;
        messageId: string;
      };

      const parse = reportSchema.safeParse(request.body);
      if (!parse.success) {
        err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
        return;
      }

      // Verify channel exists
      const channel = await prisma.channel.findFirst({
        where: { id: channelId, deleted_at: null },
        select: { id: true, community_id: true },
      });
      if (!channel) { notFound(reply); return; }

      // Verify reporter is a member of the community
      try {
        await requireMembership(request.userId, channel.community_id);
      } catch (e) {
        if (e instanceof PermissionError) { forbidden(reply); return; }
        throw e;
      }

      // Verify message exists
      const message = await prisma.message.findFirst({
        where: { id: messageId, channel_id: channelId, deleted_at: null },
        select: { id: true },
      });
      if (!message) { notFound(reply); return; }

      // Prevent duplicate reports from the same user for the same message
      const duplicate = await prisma.contentReport.findFirst({
        where: { reporter_id: request.userId, message_id: messageId },
      });
      if (duplicate) {
        ok(reply, { message: "Already reported." });
        return;
      }

      await prisma.contentReport.create({
        data: {
          reporter_id: request.userId,
          message_id: messageId,
          reason: parse.data.reason,
        },
      });

      // Notify abuse contact
      await emailQueue.add("EMAIL_SEND", {
        to: env.ABUSE_CONTACT_EMAIL,
        template: "content-report",
        data: {
          message_id: messageId,
          channel_id: channelId,
          community_id: channel.community_id,
          reason: parse.data.reason,
        },
      });

      request.log.info({ event: "content.reported", message_id: messageId });
      ok(reply, { message: "Report submitted. Thank you." });
    },
  );
};

export default reportRoutes;
