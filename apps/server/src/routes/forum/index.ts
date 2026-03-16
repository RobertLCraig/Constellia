/**
 * Forum channel routes (Task 1.18 — Forum Channels Lite).
 *
 * Forum channels use the existing Message model with thread_id:
 * - Root posts: messages with thread_id = null
 * - Replies: messages with thread_id = <root_message_id>
 *
 * POST   /api/v1/channels/:channelId/threads            — create thread (root post)
 * GET    /api/v1/channels/:channelId/threads            — list threads (cursor-paginated)
 * GET    /api/v1/channels/:channelId/threads/:threadId  — get thread + replies
 * POST   /api/v1/channels/:channelId/threads/:threadId/replies — reply to thread
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, requireOwner, PermissionError } from "../../lib/permissions.js";
import { ok, created, err, forbidden, notFound } from "../../lib/response.js";
import { publish, channelTopic } from "../../ws/pubsub.js";
import { ServerEvent } from "@constellia/shared";

const authorSelect = {
  id: true,
  username: true,
  display_name: true,
  avatar_url: true,
};

const messageSelect = {
  id: true,
  channel_id: true,
  author_id: true,
  thread_id: true,
  content: true,
  content_encrypted: true,
  edited_at: true,
  created_at: true,
  author: { select: authorSelect },
};

const createPostSchema = z.object({
  title: z.string().min(1).max(200), // Thread title stored as first line of content
  content: z.string().min(1).max(4000),
});

const replySchema = z.object({
  content: z.string().min(1).max(4000),
});

async function verifyForumChannel(channelId: string) {
  return prisma.channel.findFirst({
    where: { id: channelId, type: "forum", deleted_at: null },
    select: { id: true, community_id: true },
  });
}

const forumRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Create thread ──
  fastify.post("/:channelId/threads", { preHandler }, async (request, reply) => {
    const { channelId } = request.params as { channelId: string };
    const parse = createPostSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    const channel = await verifyForumChannel(channelId);
    if (!channel) { notFound(reply); return; }

    try { await requireMembership(request.userId, channel.community_id); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    // Store title as first line, body as rest (simple convention for lite implementation)
    const fullContent = `${parse.data.title}\n\n${parse.data.content}`;

    const post = await prisma.message.create({
      data: {
        channel_id: channelId,
        author_id: request.userId,
        content: fullContent,
        thread_id: null, // Root post
      },
      select: messageSelect,
    });

    await publish(channelTopic(channelId), ServerEvent.MESSAGE_CREATED, {
      message: post,
      community_id: channel.community_id,
    });

    request.log.info({ event: "forum.thread.created", thread_id: post.id });
    created(reply, { thread: post });
  });

  // ── List threads ──
  fastify.get("/:channelId/threads", { preHandler }, async (request, reply) => {
    const { channelId } = request.params as { channelId: string };
    const query = request.query as { before?: string; limit?: string };

    const channel = await verifyForumChannel(channelId);
    if (!channel) { notFound(reply); return; }

    try { await requireMembership(request.userId, channel.community_id); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    const limit = Math.min(parseInt(query.limit ?? "50", 10), 100);
    let cursorDate: Date | undefined;
    if (query.before) {
      const cursor = await prisma.message.findFirst({ where: { id: query.before }, select: { created_at: true } });
      if (cursor) cursorDate = cursor.created_at;
    }

    const threads = await prisma.message.findMany({
      where: {
        channel_id: channelId,
        thread_id: null, // Root posts only
        deleted_at: null,
        ...(cursorDate && { created_at: { lt: cursorDate } }),
      },
      select: {
        ...messageSelect,
        _count: { select: { replies: { where: { deleted_at: null } } } },
      },
      orderBy: { created_at: "desc" },
      take: limit,
    });

    ok(reply, {
      threads: threads.map((t) => ({ ...t, reply_count: t._count.replies })),
      has_more: threads.length === limit,
      oldest_id: threads[threads.length - 1]?.id ?? null,
    });
  });

  // ── Get thread + replies ──
  fastify.get("/:channelId/threads/:threadId", { preHandler }, async (request, reply) => {
    const { channelId, threadId } = request.params as { channelId: string; threadId: string };

    const channel = await verifyForumChannel(channelId);
    if (!channel) { notFound(reply); return; }

    try { await requireMembership(request.userId, channel.community_id); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    const thread = await prisma.message.findFirst({
      where: { id: threadId, channel_id: channelId, thread_id: null, deleted_at: null },
      select: {
        ...messageSelect,
        replies: {
          where: { deleted_at: null },
          select: messageSelect,
          orderBy: { created_at: "asc" },
        },
      },
    });

    if (!thread) { notFound(reply); return; }

    ok(reply, { thread });
  });

  // ── Reply to thread ──
  fastify.post("/:channelId/threads/:threadId/replies", { preHandler }, async (request, reply) => {
    const { channelId, threadId } = request.params as { channelId: string; threadId: string };
    const parse = replySchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    const channel = await verifyForumChannel(channelId);
    if (!channel) { notFound(reply); return; }

    try { await requireMembership(request.userId, channel.community_id); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    const rootPost = await prisma.message.findFirst({
      where: { id: threadId, channel_id: channelId, thread_id: null, deleted_at: null },
      select: { id: true },
    });
    if (!rootPost) { notFound(reply); return; }

    const reply_ = await prisma.message.create({
      data: {
        channel_id: channelId,
        author_id: request.userId,
        content: parse.data.content,
        thread_id: threadId,
      },
      select: messageSelect,
    });

    await publish(channelTopic(channelId), ServerEvent.MESSAGE_CREATED, {
      message: reply_,
      community_id: channel.community_id,
      thread_id: threadId,
    });

    request.log.info({ event: "forum.reply.created", thread_id: threadId, reply_id: reply_.id });
    created(reply, { reply: reply_ });
  });
};

export default forumRoutes;
