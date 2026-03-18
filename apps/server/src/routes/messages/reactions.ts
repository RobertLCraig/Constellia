/**
 * Reaction routes (Phase 8A).
 *
 * PUT    /api/v1/channels/:channelId/messages/:messageId/reactions/:emoji  — add reaction
 * DELETE /api/v1/channels/:channelId/messages/:messageId/reactions/:emoji  — remove reaction
 * GET    /api/v1/channels/:channelId/messages/:messageId/reactions         — list reactions
 */

import type { FastifyPluginAsync } from "fastify";
import { prisma } from "../../lib/prisma.js";
import {
  requireChannelPermission, PermissionError,
} from "../../lib/permissions.js";
import { ok, err, forbidden, notFound } from "../../lib/response.js";
import { publish, channelTopic } from "../../ws/pubsub.js";
import { ChannelPermission, ServerEvent } from "@constellia/shared";

// Only allow emoji shortcodes, unicode emoji, or custom emoji IDs (max 32 chars)
const EMOJI_RE = /^[\w\p{Emoji_Presentation}\p{Extended_Pictographic}+\-]{1,32}$/u;

const reactionRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Add reaction ──
  fastify.put("/:channelId/messages/:messageId/reactions/:emoji", { preHandler }, async (request, reply) => {
    const { channelId, messageId, emoji } = request.params as {
      channelId: string;
      messageId: string;
      emoji: string;
    };

    const decoded = decodeURIComponent(emoji);
    if (!EMOJI_RE.test(decoded)) {
      err(reply, "INVALID_EMOJI", "Invalid emoji", 422);
      return;
    }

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

    const message = await prisma.message.findFirst({
      where: { id: messageId, channel_id: channelId, deleted_at: null },
      select: { id: true },
    });
    if (!message) { notFound(reply); return; }

    // Upsert — ignore if already exists
    const reaction = await prisma.messageReaction.upsert({
      where: {
        message_id_user_id_emoji: {
          message_id: messageId,
          user_id: request.userId,
          emoji: decoded,
        },
      },
      create: {
        message_id: messageId,
        user_id: request.userId,
        emoji: decoded,
      },
      update: {},
      select: {
        id: true,
        emoji: true,
        user_id: true,
        created_at: true,
        user: { select: { id: true, username: true, display_name: true, avatar_url: true } },
      },
    });

    await publish(channelTopic(channelId), ServerEvent.MESSAGE_REACTION_ADDED, {
      message_id: messageId,
      channel_id: channelId,
      community_id: channel.community_id,
      reaction: {
        emoji: decoded,
        user_id: request.userId,
        user: reaction.user,
      },
    });

    request.log.info({ event: "reaction.added", message_id: messageId, emoji: decoded });
    ok(reply, { reaction });
  });

  // ── Remove reaction ──
  fastify.delete("/:channelId/messages/:messageId/reactions/:emoji", { preHandler }, async (request, reply) => {
    const { channelId, messageId, emoji } = request.params as {
      channelId: string;
      messageId: string;
      emoji: string;
    };

    const decoded = decodeURIComponent(emoji);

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

    const deleted = await prisma.messageReaction.deleteMany({
      where: {
        message_id: messageId,
        user_id: request.userId,
        emoji: decoded,
      },
    });

    if (deleted.count === 0) {
      notFound(reply, "Reaction not found");
      return;
    }

    await publish(channelTopic(channelId), ServerEvent.MESSAGE_REACTION_REMOVED, {
      message_id: messageId,
      channel_id: channelId,
      community_id: channel.community_id,
      emoji: decoded,
      user_id: request.userId,
    });

    request.log.info({ event: "reaction.removed", message_id: messageId, emoji: decoded });
    ok(reply, { message: "Reaction removed." });
  });

  // ── List reactions for a message ──
  fastify.get("/:channelId/messages/:messageId/reactions", { preHandler }, async (request, reply) => {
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
        request.userId, channel.community_id, channelId, ChannelPermission.READ_MESSAGES,
      );
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const reactions = await prisma.messageReaction.findMany({
      where: { message_id: messageId },
      select: {
        id: true,
        emoji: true,
        user_id: true,
        created_at: true,
        user: { select: { id: true, username: true, display_name: true, avatar_url: true } },
      },
      orderBy: { created_at: "asc" },
    });

    // Group by emoji for convenience
    const grouped: Record<string, { emoji: string; count: number; users: typeof reactions }> = {};
    for (const r of reactions) {
      if (!grouped[r.emoji]) {
        grouped[r.emoji] = { emoji: r.emoji, count: 0, users: [] };
      }
      grouped[r.emoji].count++;
      grouped[r.emoji].users.push(r);
    }

    ok(reply, { reactions: Object.values(grouped) });
  });
};

export default reactionRoutes;
