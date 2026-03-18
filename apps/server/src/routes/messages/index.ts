/**
 * Message routes (Task 1.8 + Phase 4).
 *
 * POST   /api/v1/channels/:channelId/messages               — send message
 * GET    /api/v1/channels/:channelId/messages               — list (cursor-based, last 50)
 * PATCH  /api/v1/channels/:channelId/messages/:id           — edit message (author or moderator)
 * DELETE /api/v1/channels/:channelId/messages/:id           — soft delete (author or moderator/owner)
 * GET    /api/v1/channels/:channelId/messages/:id/edits     — edit history (members only)
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import {
  requireMembership, requireChannelPermission, PermissionError,
} from "../../lib/permissions.js";
import { ok, created, err, forbidden, notFound } from "../../lib/response.js";
import { publish, channelTopic, communityChannel } from "../../ws/pubsub.js";
import { ChannelPermission, ServerEvent } from "@constellia/shared";
import { redisPub as redis } from "../../lib/redis.js";
import { getMembership } from "../../lib/permissions.js";
import { checkAutoMod } from "../../lib/automod.js";
import { enrichWithNicknames } from "../../lib/nicknames.js";

const sendSchema = z.object({
  content: z.string().min(1).max(4000),
  nonce: z.string().max(64).optional(), // Client-generated dedup key
  attachment_ids: z.array(z.string().uuid()).max(10).optional(),
  reply_to: z.string().uuid().optional(), // Phase 11: reply to a message (thread)
});

const editSchema = z.object({
  content: z.string().min(1).max(4000),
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
      select: { id: true, community_id: true, slowmode_seconds: true },
    });
    if (!channel) { notFound(reply); return; }

    // Verify SEND_MESSAGES permission (respects channel overrides)
    try {
      await requireChannelPermission(
        request.userId, channel.community_id, channelId, ChannelPermission.SEND_MESSAGES,
      );
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    // Slowmode enforcement — moderators and owners bypass
    if (channel.slowmode_seconds > 0) {
      const ctx = await getMembership(request.userId, channel.community_id);
      if (ctx && !ctx.isModerator && !ctx.isOwner) {
        const slowKey = `slowmode:${channelId}:${request.userId}`;
        const existing = await redis.get(slowKey);
        if (existing) {
          const ttl = await redis.ttl(slowKey);
          err(reply, "SLOWMODE", `Slowmode active. Try again in ${ttl}s.`, 429);
          return;
        }
        await redis.setex(slowKey, channel.slowmode_seconds, "1");
      }
    }

    // Auto-moderation check
    const autoModResult = await checkAutoMod(channel.community_id, parse.data.content);
    if (autoModResult?.blocked) {
      err(reply, "AUTOMOD_BLOCKED", autoModResult.reason, 403);
      return;
    }
    if (autoModResult) {
      // Non-blocking action — log it but allow the message
      request.log.warn({
        event: "automod.triggered",
        rule: autoModResult.ruleName,
        action: autoModResult.action,
        reason: autoModResult.reason,
        user_id: request.userId,
        channel_id: channelId,
      });
    }

    const message = await prisma.message.create({
      data: {
        channel_id: channelId,
        author_id: request.userId,
        content: parse.data.content,
        ...(parse.data.reply_to && { thread_id: parse.data.reply_to }),
      },
      select: {
        id: true,
        channel_id: true,
        author_id: true,
        thread_id: true,
        content: true,
        content_encrypted: true,
        edited_at: true,
        pinned_at: true,
        pinned_by: true,
        created_at: true,
        author: {
          select: {
            id: true,
            username: true,
            display_name: true,
            avatar_url: true,
          },
        },
        thread: {
          select: {
            id: true,
            content: true,
            author: { select: { id: true, username: true, display_name: true } },
          },
        },
        _count: { select: { replies: { where: { deleted_at: null } } } },
        attachments: {
          select: {
            id: true,
            filename: true,
            mime_type: true,
            size_bytes: true,
            width: true,
            height: true,
          },
        },
        reactions: {
          select: {
            id: true,
            emoji: true,
            user_id: true,
            user: { select: { id: true, username: true, display_name: true } },
          },
        },
      },
    });

    if (parse.data.attachment_ids?.length) {
      await prisma.attachment.updateMany({
        where: {
          id: { in: parse.data.attachment_ids },
          channel_id: channelId,
          uploaded_by: request.userId,
          message_id: null,
        },
        data: { message_id: message.id },
      });
    }

    // Enrich with community nickname
    const [enriched] = await enrichWithNicknames([message], channel.community_id);
    const enrichedMessage = enriched ?? message;

    // Publish to channel topic (all subscribers receive in real-time)
    await publish(channelTopic(channelId), ServerEvent.MESSAGE_CREATED, {
      message: enrichedMessage,
      community_id: channel.community_id,
    });

    // Also publish to community channel so sidebar unread counts can update
    await publish(communityChannel(channel.community_id), ServerEvent.MESSAGE_CREATED, {
      message: enrichedMessage,
      community_id: channel.community_id,
    });

    request.log.info({ event: "message.created", message_id: message.id, channel_id: channelId });
    created(reply, { message: enrichedMessage });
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

    // Verify READ_MESSAGES permission
    try {
      await requireChannelPermission(
        request.userId, channel.community_id, channelId, ChannelPermission.READ_MESSAGES,
      );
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
        thread_id: true,
        content: true,
        content_encrypted: true,
        edited_at: true,
        pinned_at: true,
        pinned_by: true,
        created_at: true,
        author: {
          select: {
            id: true,
            username: true,
            display_name: true,
            avatar_url: true,
          },
        },
        thread: {
          select: {
            id: true,
            content: true,
            author: { select: { id: true, username: true, display_name: true } },
          },
        },
        _count: { select: { replies: { where: { deleted_at: null } } } },
        attachments: {
          select: {
            id: true,
            filename: true,
            mime_type: true,
            size_bytes: true,
            width: true,
            height: true,
          },
        },
        reactions: {
          select: {
            id: true,
            emoji: true,
            user_id: true,
            user: { select: { id: true, username: true, display_name: true } },
          },
        },
      },
      orderBy: { created_at: "desc" },
      take: limit,
    });

    // Return in ascending order (oldest first)
    const ordered = messages.reverse();
    const hasMore = messages.length === limit;

    // Enrich with community nicknames
    const enriched = await enrichWithNicknames(ordered, channel.community_id);

    ok(reply, {
      messages: enriched,
      has_more: hasMore,
      oldest_id: enriched[0]?.id ?? null,
    });
  });

  // ── Edit message (author or user with MANAGE_MESSAGES) ──
  fastify.patch("/:channelId/messages/:messageId", { preHandler }, async (request, reply) => {
    const { channelId, messageId } = request.params as {
      channelId: string;
      messageId: string;
    };

    const parse = editSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    const channel = await prisma.channel.findFirst({
      where: { id: channelId, deleted_at: null },
      select: { id: true, community_id: true },
    });
    if (!channel) { notFound(reply); return; }

    const message = await prisma.message.findFirst({
      where: { id: messageId, channel_id: channelId, deleted_at: null },
      select: { id: true, author_id: true, content: true },
    });
    if (!message) { notFound(reply); return; }

    const isAuthor = message.author_id === request.userId;
    if (!isAuthor) {
      // Non-authors need MANAGE_MESSAGES permission
      try {
        await requireChannelPermission(
          request.userId, channel.community_id, channelId, ChannelPermission.MANAGE_MESSAGES,
        );
      } catch (e) {
        if (e instanceof PermissionError) { forbidden(reply); return; }
        throw e;
      }
    } else {
      // Authors must still be a member
      try {
        await requireMembership(request.userId, channel.community_id);
      } catch (e) {
        if (e instanceof PermissionError) { forbidden(reply); return; }
        throw e;
      }
    }

    const now = new Date();

    // Snapshot old content into edit history, then update
    const [, updated] = await prisma.$transaction([
      prisma.messageEdit.create({
        data: {
          message_id: messageId,
          content: message.content,
          edited_at: now,
        },
      }),
      prisma.message.update({
        where: { id: messageId },
        data: { content: parse.data.content, edited_at: now },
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
              id: true, username: true, display_name: true, avatar_url: true,
            },
          },
        },
      }),
    ]);

    await publish(channelTopic(channelId), ServerEvent.MESSAGE_UPDATED, {
      message: updated,
      community_id: channel.community_id,
    });

    request.log.info({ event: "message.edited", message_id: messageId });
    ok(reply, { message: updated });
  });

  // ── Edit history ──
  fastify.get("/:channelId/messages/:messageId/edits", { preHandler }, async (request, reply) => {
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
      await requireMembership(request.userId, channel.community_id);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const edits = await prisma.messageEdit.findMany({
      where: { message_id: messageId },
      select: { id: true, message_id: true, content: true, edited_at: true },
      orderBy: { edited_at: "asc" },
    });

    ok(reply, { edits });
  });

  // ── Delete message (author or user with MANAGE_MESSAGES) ──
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

    const isAuthor = message.author_id === request.userId;
    if (!isAuthor) {
      // Non-authors need MANAGE_MESSAGES to delete
      try {
        await requireChannelPermission(
          request.userId, channel.community_id, channelId, ChannelPermission.MANAGE_MESSAGES,
        );
      } catch (e) {
        if (e instanceof PermissionError) { forbidden(reply); return; }
        throw e;
      }
    } else {
      try {
        await requireMembership(request.userId, channel.community_id);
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

  // ── Get thread replies ──
  fastify.get("/:channelId/messages/:messageId/replies", { preHandler }, async (request, reply) => {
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
      await requireMembership(request.userId, channel.community_id);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const replies = await prisma.message.findMany({
      where: { thread_id: messageId, channel_id: channelId, deleted_at: null },
      select: {
        id: true,
        channel_id: true,
        author_id: true,
        thread_id: true,
        content: true,
        edited_at: true,
        created_at: true,
        author: {
          select: { id: true, username: true, display_name: true, avatar_url: true },
        },
      },
      orderBy: { created_at: "asc" },
    });

    const enriched = await enrichWithNicknames(replies, channel.community_id);

    ok(reply, { replies: enriched });
  });
};

export default messageRoutes;
