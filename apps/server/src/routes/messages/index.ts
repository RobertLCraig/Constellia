/**
 * Message routes (Task 1.8).
 *
 * POST   /api/v1/channels/:channelId/messages          — send message
 * GET    /api/v1/channels/:channelId/messages          — list (cursor-based, last 50)
 * DELETE /api/v1/channels/:channelId/messages/:id      — soft delete (own message or owner)
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, requireOwner, PermissionError } from "../../lib/permissions.js";
import { ok, created, err, forbidden, notFound } from "../../lib/response.js";
import { publish, channelTopic, communityChannel } from "../../ws/pubsub.js";
import { ServerEvent } from "@constellia/shared";

const sendSchema = z.object({
  content: z.string().min(1).max(4000),
  nonce: z.string().max(64).optional(), // Client-generated dedup key
});

const messageRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Send message ──
  fastify.post("/:channelId/messages", { preHandler }, async (request, reply) => {
    const { channelId } = request.params as { channelId: string };
    const parse = sendSchema.safeParse(request.body);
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

    // Verify membership
    try {
      await requireMembership(request.userId, channel.community_id);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const message = await prisma.message.create({
      data: {
        channel_id: channelId,
        author_id: request.userId,
        content: parse.data.content,
      },
      select: {
        id: true,
        channel_id: true,
        author_id: true,
        content: true,
        content_encrypted: true,
        edited_at: true,
        created_at: true,
        author: {
          select: {
            id: true,
            username: true,
            display_name: true,
            avatar_url: true,
          },
        },
      },
    });

    // Publish to channel topic (all subscribers receive in real-time)
    await publish(channelTopic(channelId), ServerEvent.MESSAGE_CREATED, {
      message,
      community_id: channel.community_id,
    });

    // Also publish to community channel so sidebar unread counts can update
    await publish(communityChannel(channel.community_id), ServerEvent.MESSAGE_CREATED, {
      message,
      community_id: channel.community_id,
    });

    request.log.info({ event: "message.created", message_id: message.id, channel_id: channelId });
    created(reply, { message });
  });

  // ── List messages (cursor-based pagination) ──
  fastify.get("/:channelId/messages", { preHandler }, async (request, reply) => {
    const { channelId } = request.params as { channelId: string };
    const query = request.query as { before?: string; limit?: string };

    const limit = Math.min(parseInt(query.limit ?? "50", 10), 100);
    const before = query.before; // Message ID cursor (exclusive upper bound by created_at)

    // Verify channel exists
    const channel = await prisma.channel.findFirst({
      where: { id: channelId, deleted_at: null },
      select: { id: true, community_id: true },
    });
    if (!channel) { notFound(reply); return; }

    // Verify membership
    try {
      await requireMembership(request.userId, channel.community_id);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    // Resolve cursor to a timestamp
    let cursorDate: Date | undefined;
    if (before) {
      const cursorMsg = await prisma.message.findFirst({
        where: { id: before },
        select: { created_at: true },
      });
      if (cursorMsg) cursorDate = cursorMsg.created_at;
    }

    const messages = await prisma.message.findMany({
      where: {
        channel_id: channelId,
        deleted_at: null,
        ...(cursorDate && { created_at: { lt: cursorDate } }),
      },
      select: {
        id: true,
        channel_id: true,
        author_id: true,
        content: true,
        content_encrypted: true,
        edited_at: true,
        created_at: true,
        author: {
          select: {
            id: true,
            username: true,
            display_name: true,
            avatar_url: true,
          },
        },
      },
      orderBy: { created_at: "desc" },
      take: limit,
    });

    // Return in ascending order (oldest first)
    const ordered = messages.reverse();
    const hasMore = messages.length === limit;

    ok(reply, {
      messages: ordered,
      has_more: hasMore,
      oldest_id: ordered[0]?.id ?? null,
    });
  });

  // ── Delete message (own message or community owner) ──
  fastify.delete("/:channelId/messages/:messageId", { preHandler }, async (request, reply) => {
    const { channelId, messageId } = request.params as {
      channelId: string;
      messageId: string;
    };

    const channel = await prisma.channel.findFirst({
      where: { id: channelId, deleted_at: null },
      select: { id: true, community_id: true },
    });
    if (!channel) { notFound(reply); return; }

    const message = await prisma.message.findFirst({
      where: { id: messageId, channel_id: channelId, deleted_at: null },
      select: { id: true, author_id: true },
    });
    if (!message) { notFound(reply); return; }

    // Allow if author OR community owner
    const isAuthor = message.author_id === request.userId;
    if (!isAuthor) {
      try {
        await requireOwner(request.userId, channel.community_id);
      } catch (e) {
        if (e instanceof PermissionError) { forbidden(reply); return; }
        throw e;
      }
    }

    await prisma.message.update({
      where: { id: messageId },
      data: { deleted_at: new Date() },
    });

    await publish(channelTopic(channelId), ServerEvent.MESSAGE_DELETED, {
      message_id: messageId,
      channel_id: channelId,
      community_id: channel.community_id,
    });

    request.log.info({ event: "message.deleted", message_id: messageId });
    ok(reply, { message: "Message deleted." });
  });
};

export default messageRoutes;
