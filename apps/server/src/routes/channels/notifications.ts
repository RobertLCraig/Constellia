/**
 * Per-channel notification preferences (Phase 12).
 *
 * GET  /communities/:communityId/channels/:channelId/notifications  — get preference
 * PUT  /communities/:communityId/channels/:channelId/notifications  — set preference
 *
 * Levels: "all" (default) | "mentions" | "none"
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, PermissionError } from "../../lib/permissions.js";
import { ok, err, forbidden } from "../../lib/response.js";

const LEVELS = ["all", "mentions", "none"] as const;

const setSchema = z.object({
  level: z.enum(LEVELS),
});

const notificationRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Get notification preference for a channel ──
  fastify.get("/:communityId/channels/:channelId/notifications", { preHandler }, async (request, reply) => {
    const { communityId, channelId } = request.params as { communityId: string; channelId: string };

    try {
      await requireMembership(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    // Verify channel belongs to this community
    const channel = await prisma.channel.findFirst({
      where: { id: channelId, community_id: communityId, deleted_at: null },
    });
    if (!channel) {
      err(reply, "NOT_FOUND", "Channel not found in this community", 404);
      return;
    }

    const pref = await prisma.notificationPreference.findFirst({
      where: { user_id: request.userId, community_id: communityId, channel_id: channelId },
      select: { id: true, level: true },
    });

    ok(reply, { level: pref?.level ?? "all" });
  });

  // ── Set notification preference for a channel ──
  fastify.put("/:communityId/channels/:channelId/notifications", { preHandler }, async (request, reply) => {
    const { communityId, channelId } = request.params as { communityId: string; channelId: string };
    const parse = setSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    try {
      await requireMembership(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    // Verify channel belongs to this community
    const channel = await prisma.channel.findFirst({
      where: { id: channelId, community_id: communityId, deleted_at: null },
    });
    if (!channel) {
      err(reply, "NOT_FOUND", "Channel not found in this community", 404);
      return;
    }

    // Upsert — uses the unique constraint [user_id, community_id, channel_id]
    const pref = await prisma.notificationPreference.upsert({
      where: {
        user_id_community_id_channel_id: {
          user_id: request.userId,
          community_id: communityId,
          channel_id: channelId,
        },
      },
      create: {
        user_id: request.userId,
        community_id: communityId,
        channel_id: channelId,
        level: parse.data.level,
      },
      update: {
        level: parse.data.level,
      },
      select: { id: true, level: true },
    });

    ok(reply, { level: pref.level });
  });
};

export default notificationRoutes;
