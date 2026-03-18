/**
 * Channel routes (Task 1.7).
 *
 * POST   /api/v1/communities/:communityId/channels       — create (owner only)
 * GET    /api/v1/communities/:communityId/channels       — list
 * PATCH  /api/v1/communities/:communityId/channels/:id   — update (owner only)
 * DELETE /api/v1/communities/:communityId/channels/:id   — soft delete (owner only)
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, requireOwner, PermissionError } from "../../lib/permissions.js";
import { ok, created, err, forbidden, notFound } from "../../lib/response.js";
import { ChannelType } from "@constellia/shared";

const createSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9-_]+$/i, "Channel name may only contain letters, numbers, hyphens, and underscores"),
  type: z.nativeEnum(ChannelType).default(ChannelType.TEXT),
  category_id: z.string().uuid().optional().nullable(),
  sort_order: z.number().int().optional(),
});

const updateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(1024).nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  sort_order: z.number().int().optional(),
  visible: z.boolean().optional(),
  slowmode_seconds: z.number().int().min(0).max(21600).optional(), // 0 = off, max 6 hours
});

const channelRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Create channel ──
  fastify.post("/:communityId/channels", { preHandler }, async (request, reply) => {
    const { communityId } = request.params as { communityId: string };
    const parse = createSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    try {
      await requireOwner(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    // Get next sort_order if not specified
    let sortOrder = parse.data.sort_order;
    if (sortOrder === undefined) {
      const last = await prisma.channel.findFirst({
        where: { community_id: communityId, deleted_at: null },
        orderBy: { sort_order: "desc" },
        select: { sort_order: true },
      });
      sortOrder = (last?.sort_order ?? -1) + 1;
    }

    const channel = await prisma.channel.create({
      data: {
        community_id: communityId,
        name: parse.data.name.toLowerCase().replace(/\s+/g, "-"),
        type: parse.data.type,
        category_id: parse.data.category_id ?? null,
        sort_order: sortOrder,
      },
      select: {
        id: true,
        community_id: true,
        name: true,
        description: true,
        type: true,
        category_id: true,
        sort_order: true,
        visible: true,
        created_at: true,
      },
    });

    request.log.info({ event: "channel.created", channel_id: channel.id });
    created(reply, { channel });
  });

  // ── List channels ──
  fastify.get("/:communityId/channels", { preHandler }, async (request, reply) => {
    const { communityId } = request.params as { communityId: string };

    try {
      await requireMembership(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    // Non-owners only see visible channels
    const isOwner = await prisma.communityMember.findFirst({
      where: { user_id: request.userId, community_id: communityId, role: "owner", deleted_at: null },
    });

    const channels = await prisma.channel.findMany({
      where: {
        community_id: communityId,
        deleted_at: null,
        ...(isOwner ? {} : { visible: true }),
      },
      select: {
        id: true,
        community_id: true,
        name: true,
        description: true,
        type: true,
        category_id: true,
        sort_order: true,
        visible: true,
        created_at: true,
      },
      orderBy: [{ category_id: "asc" }, { sort_order: "asc" }],
    });

    ok(reply, { channels });
  });

  // ── Update channel (owner only) ──
  fastify.patch("/:communityId/channels/:channelId", { preHandler }, async (request, reply) => {
    const { communityId, channelId } = request.params as {
      communityId: string;
      channelId: string;
    };
    const parse = updateSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    try {
      await requireOwner(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const existing = await prisma.channel.findFirst({
      where: { id: channelId, community_id: communityId, deleted_at: null },
    });
    if (!existing) { notFound(reply); return; }

    const channel = await prisma.channel.update({
      where: { id: channelId },
      data: {
        ...(parse.data.name && { name: parse.data.name.toLowerCase() }),
        ...(parse.data.description !== undefined && { description: parse.data.description }),
        ...(parse.data.category_id !== undefined && { category_id: parse.data.category_id }),
        ...(parse.data.sort_order !== undefined && { sort_order: parse.data.sort_order }),
        ...(parse.data.visible !== undefined && { visible: parse.data.visible }),
        ...(parse.data.slowmode_seconds !== undefined && { slowmode_seconds: parse.data.slowmode_seconds }),
      },
      select: {
        id: true,
        community_id: true,
        name: true,
        description: true,
        type: true,
        category_id: true,
        sort_order: true,
        visible: true,
        created_at: true,
      },
    });

    ok(reply, { channel });
  });

  // ── Delete channel (owner only, soft delete) ──
  fastify.delete("/:communityId/channels/:channelId", { preHandler }, async (request, reply) => {
    const { communityId, channelId } = request.params as {
      communityId: string;
      channelId: string;
    };

    try {
      await requireOwner(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const existing = await prisma.channel.findFirst({
      where: { id: channelId, community_id: communityId, deleted_at: null },
    });
    if (!existing) { notFound(reply); return; }

    await prisma.channel.update({
      where: { id: channelId },
      data: { deleted_at: new Date() },
    });

    ok(reply, { message: "Channel deleted." });
  });
};

export default channelRoutes;
