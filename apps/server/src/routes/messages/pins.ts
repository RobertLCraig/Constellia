/**
 * Pin routes (Phase 8A).
 *
 * POST   /api/v1/channels/:channelId/messages/:messageId/pin  — pin message
 * DELETE /api/v1/channels/:channelId/messages/:messageId/pin  — unpin message
 * GET    /api/v1/channels/:channelId/pins                     — list pinned messages
 */

import type { FastifyPluginAsync } from "fastify";
import { prisma } from "../../lib/prisma.js";
import {
  requireChannelPermission, PermissionError,
} from "../../lib/permissions.js";
import { ok, forbidden, notFound } from "../../lib/response.js";
import { publish, channelTopic } from "../../ws/pubsub.js";
import { ChannelPermission, ServerEvent, AuditAction } from "@constellia/shared";
import { writeAuditLog } from "../../lib/audit.js";

const MAX_PINS_PER_CHANNEL = 50;

const pinRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Pin message ──
  fastify.post("/:channelId/messages/:messageId/pin", { preHandler }, async (request, reply) => {
    const { channelId, messageId } = request.params as {
      channelId: string;
      messageId: string;
    };

    const channel = await prisma.channel.findFirst({
      where: { id: channelId, deleted_at: null },
      select: { id: true, community_id: true },
    });
    if (!channel) { notFound(reply); return; }

    // Require MANAGE_MESSAGES to pin
    try {
      await requireChannelPermission(
        request.userId, channel.community_id, channelId, ChannelPermission.MANAGE_MESSAGES,
      );
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const message = await prisma.message.findFirst({
      where: { id: messageId, channel_id: channelId, deleted_at: null },
      select: { id: true, pinned_at: true },
    });
    if (!message) { notFound(reply); return; }

    // Already pinned — idempotent
    if (message.pinned_at) {
      ok(reply, { message: "Already pinned." });
      return;
    }

    // Enforce pin limit
    const pinCount = await prisma.message.count({
      where: { channel_id: channelId, deleted_at: null, pinned_at: { not: null } },
    });
    if (pinCount >= MAX_PINS_PER_CHANNEL) {
      return reply.status(400).send({
        status: "error",
        error: { code: "PIN_LIMIT", message: `Maximum ${MAX_PINS_PER_CHANNEL} pinned messages per channel.` },
      });
    }

    const updated = await prisma.message.update({
      where: { id: messageId },
      data: { pinned_at: new Date(), pinned_by: request.userId },
      select: {
        id: true,
        channel_id: true,
        author_id: true,
        content: true,
        pinned_at: true,
        pinned_by: true,
        created_at: true,
        author: { select: { id: true, username: true, display_name: true, avatar_url: true } },
      },
    });

    await publish(channelTopic(channelId), ServerEvent.MESSAGE_PINNED, {
      message: updated,
      channel_id: channelId,
      community_id: channel.community_id,
      pinned_by: request.userId,
    });

    await writeAuditLog({
      communityId: channel.community_id,
      actorId: request.userId,
      action: AuditAction.MESSAGE_PINNED,
      targetType: "message",
      targetId: messageId,
    });

    request.log.info({ event: "message.pinned", message_id: messageId });
    ok(reply, { message: updated });
  });

  // ── Unpin message ──
  fastify.delete("/:channelId/messages/:messageId/pin", { preHandler }, async (request, reply) => {
    const { channelId, messageId } = request.params as {
      channelId: string;
      messageId: string;
    };

    const channel = await prisma.channel.findFirst({
      where: { id: channelId, deleted_at: null },
      select: { id: true, community_id: true },
    });
    if (!channel) { notFound(reply); return; }

    try {
      await requireChannelPermission(
        request.userId, channel.community_id, channelId, ChannelPermission.MANAGE_MESSAGES,
      );
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const message = await prisma.message.findFirst({
      where: { id: messageId, channel_id: channelId, deleted_at: null },
      select: { id: true, pinned_at: true },
    });
    if (!message) { notFound(reply); return; }

    if (!message.pinned_at) {
      ok(reply, { message: "Not pinned." });
      return;
    }

    await prisma.message.update({
      where: { id: messageId },
      data: { pinned_at: null, pinned_by: null },
    });

    await publish(channelTopic(channelId), ServerEvent.MESSAGE_UNPINNED, {
      message_id: messageId,
      channel_id: channelId,
      community_id: channel.community_id,
      unpinned_by: request.userId,
    });

    await writeAuditLog({
      communityId: channel.community_id,
      actorId: request.userId,
      action: AuditAction.MESSAGE_UNPINNED,
      targetType: "message",
      targetId: messageId,
    });

    request.log.info({ event: "message.unpinned", message_id: messageId });
    ok(reply, { message: "Unpinned." });
  });

  // ── List pinned messages ──
  fastify.get("/:channelId/pins", { preHandler }, async (request, reply) => {
    const { channelId } = request.params as { channelId: string };

    const channel = await prisma.channel.findFirst({
      where: { id: channelId, deleted_at: null },
      select: { id: true, community_id: true },
    });
    if (!channel) { notFound(reply); return; }

    try {
      await requireChannelPermission(
        request.userId, channel.community_id, channelId, ChannelPermission.READ_MESSAGES,
      );
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const pins = await prisma.message.findMany({
      where: {
        channel_id: channelId,
        deleted_at: null,
        pinned_at: { not: null },
      },
      select: {
        id: true,
        channel_id: true,
        author_id: true,
        content: true,
        pinned_at: true,
        pinned_by: true,
        created_at: true,
        author: { select: { id: true, username: true, display_name: true, avatar_url: true } },
        pinner: { select: { id: true, username: true, display_name: true } },
      },
      orderBy: { pinned_at: "desc" },
    });

    ok(reply, { pins, count: pins.length });
  });
};

export default pinRoutes;
