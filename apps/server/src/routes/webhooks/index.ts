/**
 * Incoming Webhooks (Phase 12).
 *
 * CRUD (authenticated, owner/moderator):
 *   GET    /communities/:communityId/webhooks              — list
 *   POST   /communities/:communityId/webhooks              — create
 *   DELETE /communities/:communityId/webhooks/:webhookId   — delete (soft)
 *
 * Execution (unauthenticated — external callers):
 *   POST   /webhooks/:webhookId/:token                     — post message
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, requireModerator, PermissionError } from "../../lib/permissions.js";
import { ok, created, err, forbidden, notFound } from "../../lib/response.js";
import { writeAuditLog } from "../../lib/audit.js";
import { AuditAction, ServerEvent } from "@constellia/shared";
import { publish, channelTopic, communityChannel } from "../../ws/pubsub.js";

const createSchema = z.object({
  channel_id: z.string().uuid(),
  name: z.string().min(1).max(100),
  avatar_url: z.string().url().max(512).optional().nullable(),
});

const executeSchema = z.object({
  content: z.string().min(1).max(4000),
  username: z.string().min(1).max(100).optional(),
  avatar_url: z.string().url().max(512).optional(),
});

// ── CRUD routes (authenticated) ──────────────────────────────────────────────

export const webhookCrudRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // List webhooks for a community (moderator+ only — token is sensitive)
  fastify.get("/:communityId/webhooks", { preHandler }, async (request, reply) => {
    const { communityId } = request.params as { communityId: string };

    try {
      await requireModerator(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const webhooks = await prisma.webhook.findMany({
      where: { community_id: communityId, deleted_at: null },
      select: {
        id: true, name: true, avatar_url: true, channel_id: true,
        token: true, created_by: true, created_at: true,
      },
      orderBy: { created_at: "desc" },
    });

    // Mask token — only show last 8 chars for identification
    const masked = webhooks.map((w) => ({
      ...w,
      token_preview: `…${w.token.slice(-8)}`,
      token: undefined, // strip full token from response
    }));

    ok(reply, { webhooks: masked });
  });

  // Create webhook
  fastify.post("/:communityId/webhooks", { preHandler }, async (request, reply) => {
    const { communityId } = request.params as { communityId: string };
    const parse = createSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    try {
      await requireModerator(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    // Verify channel belongs to community
    const channel = await prisma.channel.findFirst({
      where: { id: parse.data.channel_id, community_id: communityId, deleted_at: null },
    });
    if (!channel) {
      notFound(reply, "Channel not found in this community");
      return;
    }

    const token = randomBytes(48).toString("base64url");

    const webhook = await prisma.webhook.create({
      data: {
        community_id: communityId,
        channel_id: parse.data.channel_id,
        name: parse.data.name,
        avatar_url: parse.data.avatar_url ?? null,
        token,
        created_by: request.userId,
      },
      select: { id: true, name: true, avatar_url: true, channel_id: true, token: true, created_at: true },
    });

    void writeAuditLog({
      communityId,
      actorId: request.userId,
      action: AuditAction.WEBHOOK_CREATED,
      targetType: "webhook",
      targetId: webhook.id,
      changes: { after: { name: webhook.name, channel_id: webhook.channel_id } },
    });

    created(reply, { webhook });
  });

  // Delete webhook (soft delete)
  fastify.delete("/:communityId/webhooks/:webhookId", { preHandler }, async (request, reply) => {
    const { communityId, webhookId } = request.params as { communityId: string; webhookId: string };

    try {
      await requireModerator(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const webhook = await prisma.webhook.findFirst({
      where: { id: webhookId, community_id: communityId, deleted_at: null },
    });
    if (!webhook) { notFound(reply); return; }

    await prisma.webhook.update({
      where: { id: webhookId },
      data: { deleted_at: new Date() },
    });

    void writeAuditLog({
      communityId,
      actorId: request.userId,
      action: AuditAction.WEBHOOK_DELETED,
      targetType: "webhook",
      targetId: webhookId,
      changes: { before: { name: webhook.name } },
    });

    ok(reply, { deleted: true });
  });
};

// ── Execution route (unauthenticated) ────────────────────────────────────────

export const webhookExecuteRoutes: FastifyPluginAsync = async (fastify) => {
  // Rate limit webhook executions — 30 per minute per IP
  await fastify.register((await import("@fastify/rate-limit")).default, {
    max: 30,
    timeWindow: "1 minute",
    keyGenerator: (request) => request.ip,
    errorResponseBuilder: () => ({
      success: false,
      data: null,
      error: { code: "RATE_LIMITED", message: "Too many webhook requests. Please slow down." },
      meta: null,
    }),
  });

  fastify.post("/webhooks/:webhookId/:token", async (request, reply) => {
    const { webhookId, token } = request.params as { webhookId: string; token: string };
    const parse = executeSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    // Look up webhook by ID + token
    const webhook = await prisma.webhook.findFirst({
      where: { id: webhookId, token, deleted_at: null },
      select: { id: true, channel_id: true, community_id: true, name: true, avatar_url: true, created_by: true },
    });
    if (!webhook || !webhook.created_by) {
      notFound(reply, "Webhook not found or invalid token");
      return;
    }

    // Verify channel still exists and is not soft-deleted
    const channel = await prisma.channel.findFirst({
      where: { id: webhook.channel_id, deleted_at: null },
    });
    if (!channel) {
      notFound(reply, "Webhook target channel no longer exists");
      return;
    }

    // Create message as webhook bot (author = webhook creator for DB FK)
    const message = await prisma.message.create({
      data: {
        channel_id: webhook.channel_id,
        author_id: webhook.created_by,
        content: parse.data.content,
      },
      select: {
        id: true, channel_id: true, author_id: true, content: true,
        content_encrypted: true, edited_at: true, pinned_at: true, pinned_by: true,
        created_at: true, thread_id: true,
        author: { select: { id: true, username: true, display_name: true, avatar_url: true } },
        attachments: true, reactions: true,
      },
    });

    // Override author display with webhook info
    const webhookMessage = {
      ...message,
      author: {
        ...message.author,
        display_name: parse.data.username ?? webhook.name,
        avatar_url: parse.data.avatar_url ?? webhook.avatar_url ?? message.author.avatar_url,
        nickname: null,
      },
      webhook: { id: webhook.id, name: webhook.name },
    };

    // Publish to channel + community topics
    await publish(channelTopic(webhook.channel_id), ServerEvent.MESSAGE_CREATED, {
      message: webhookMessage,
      community_id: webhook.community_id,
    });
    await publish(communityChannel(webhook.community_id), ServerEvent.MESSAGE_CREATED, {
      message: webhookMessage,
      community_id: webhook.community_id,
    });

    ok(reply, { message: webhookMessage }, undefined, 201);
  });
};
