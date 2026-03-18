/**
 * Message search route (Phase 8B).
 *
 * GET /api/v1/channels/:channelId/messages/search?q=...&limit=...&before=...
 *
 * Uses PostgreSQL pg_trgm GIN index for fast ILIKE matching.
 */

import type { FastifyPluginAsync } from "fastify";
import { prisma } from "../../lib/prisma.js";
import {
  requireChannelPermission, PermissionError,
} from "../../lib/permissions.js";
import { ok, err, forbidden, notFound } from "../../lib/response.js";
import { ChannelPermission } from "@constellia/shared";
import { enrichWithNicknames } from "../../lib/nicknames.js";

const searchRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  fastify.get("/:channelId/messages/search", { preHandler }, async (request, reply) => {
    const { channelId } = request.params as { channelId: string };
    const query = request.query as { q?: string; limit?: string; before?: string };

    const q = query.q?.trim();
    if (!q || q.length < 2) {
      err(reply, "QUERY_TOO_SHORT", "Search query must be at least 2 characters", 422);
      return;
    }

    const limit = Math.min(parseInt(query.limit ?? "25", 10), 50);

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

    // Resolve cursor
    let cursorDate: Date | undefined;
    if (query.before) {
      const cursorMsg = await prisma.message.findFirst({
        where: { id: query.before },
        select: { created_at: true },
      });
      if (cursorMsg) cursorDate = cursorMsg.created_at;
    }

    const messages = await prisma.message.findMany({
      where: {
        channel_id: channelId,
        deleted_at: null,
        content: { contains: q, mode: "insensitive" },
        ...(cursorDate && { created_at: { lt: cursorDate } }),
      },
      select: {
        id: true,
        channel_id: true,
        author_id: true,
        content: true,
        edited_at: true,
        created_at: true,
        author: {
          select: { id: true, username: true, display_name: true, avatar_url: true },
        },
      },
      orderBy: { created_at: "desc" },
      take: limit,
    });

    const enriched = await enrichWithNicknames(messages.reverse(), channel.community_id);

    ok(reply, {
      messages: enriched,
      has_more: messages.length === limit,
      query: q,
    });
  });
};

export default searchRoutes;
