/**
 * Category routes (Task 1.16 + 1.17).
 *
 * POST   /api/v1/communities/:communityId/categories         — create (owner)
 * GET    /api/v1/communities/:communityId/categories         — list
 * PATCH  /api/v1/communities/:communityId/categories/:id     — update (owner)
 * DELETE /api/v1/communities/:communityId/categories/:id     — soft delete (owner)
 *
 * PATCH  /api/v1/communities/:communityId/channels/reorder   — bulk reorder (Task 1.17)
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, requireOwner, PermissionError } from "../../lib/permissions.js";
import { ok, created, err, forbidden, notFound } from "../../lib/response.js";
import { publish, communityChannel } from "../../ws/pubsub.js";
import { ServerEvent } from "@constellia/shared";

const createSchema = z.object({
  name: z.string().min(1).max(100),
  sort_order: z.number().int().optional(),
});

const updateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  sort_order: z.number().int().optional(),
});

const reorderSchema = z.object({
  // Array of { id, sort_order } for channels
  channels: z.array(
    z.object({
      id: z.string().uuid(),
      sort_order: z.number().int(),
      category_id: z.string().uuid().nullable().optional(),
    }),
  ),
});

const categoryRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Create category ──
  fastify.post("/:communityId/categories", { preHandler }, async (request, reply) => {
    const { communityId } = request.params as { communityId: string };
    const parse = createSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    try { await requireOwner(request.userId, communityId); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    let sortOrder = parse.data.sort_order;
    if (sortOrder === undefined) {
      const last = await prisma.category.findFirst({
        where: { community_id: communityId, deleted_at: null },
        orderBy: { sort_order: "desc" },
        select: { sort_order: true },
      });
      sortOrder = (last?.sort_order ?? -1) + 1;
    }

    const category = await prisma.category.create({
      data: { community_id: communityId, name: parse.data.name, sort_order: sortOrder },
      select: { id: true, community_id: true, name: true, sort_order: true, created_at: true },
    });

    await publish(communityChannel(communityId), ServerEvent.COMMUNITY_UPDATED, {
      type: "category_created",
      category,
      community_id: communityId,
    });

    request.log.info({ event: "category.created", category_id: category.id });
    created(reply, { category });
  });

  // ── List categories ──
  fastify.get("/:communityId/categories", { preHandler }, async (request, reply) => {
    const { communityId } = request.params as { communityId: string };

    try { await requireMembership(request.userId, communityId); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    const categories = await prisma.category.findMany({
      where: { community_id: communityId, deleted_at: null },
      select: { id: true, community_id: true, name: true, sort_order: true, created_at: true },
      orderBy: { sort_order: "asc" },
    });

    ok(reply, { categories });
  });

  // ── Update category (owner only) ──
  fastify.patch("/:communityId/categories/:categoryId", { preHandler }, async (request, reply) => {
    const { communityId, categoryId } = request.params as { communityId: string; categoryId: string };
    const parse = updateSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    try { await requireOwner(request.userId, communityId); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    const existing = await prisma.category.findFirst({
      where: { id: categoryId, community_id: communityId, deleted_at: null },
    });
    if (!existing) { notFound(reply); return; }

    const category = await prisma.category.update({
      where: { id: categoryId },
      data: {
        ...(parse.data.name && { name: parse.data.name }),
        ...(parse.data.sort_order !== undefined && { sort_order: parse.data.sort_order }),
      },
      select: { id: true, community_id: true, name: true, sort_order: true, created_at: true },
    });

    await publish(communityChannel(communityId), ServerEvent.COMMUNITY_UPDATED, {
      type: "category_updated",
      category,
      community_id: communityId,
    });

    ok(reply, { category });
  });

  // ── Delete category (owner only, soft delete) ──
  fastify.delete("/:communityId/categories/:categoryId", { preHandler }, async (request, reply) => {
    const { communityId, categoryId } = request.params as { communityId: string; categoryId: string };

    try { await requireOwner(request.userId, communityId); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    const existing = await prisma.category.findFirst({
      where: { id: categoryId, community_id: communityId, deleted_at: null },
    });
    if (!existing) { notFound(reply); return; }

    // Unset category_id on all channels in this category
    await prisma.$transaction([
      prisma.channel.updateMany({
        where: { category_id: categoryId },
        data: { category_id: null },
      }),
      prisma.category.update({
        where: { id: categoryId },
        data: { deleted_at: new Date() },
      }),
    ]);

    ok(reply, { message: "Category deleted." });
  });

  // ── Bulk reorder channels (Task 1.17) ──
  fastify.patch("/:communityId/channels/reorder", { preHandler }, async (request, reply) => {
    const { communityId } = request.params as { communityId: string };
    const parse = reorderSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    try { await requireOwner(request.userId, communityId); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    // Verify all channel IDs belong to this community
    const channelIds = parse.data.channels.map((c) => c.id);
    const owned = await prisma.channel.findMany({
      where: { id: { in: channelIds }, community_id: communityId, deleted_at: null },
      select: { id: true },
    });

    if (owned.length !== channelIds.length) {
      err(reply, "VALIDATION_ERROR", "One or more channel IDs are invalid.", 422);
      return;
    }

    // Batch update sort_order and category_id
    await prisma.$transaction(
      parse.data.channels.map((c) =>
        prisma.channel.update({
          where: { id: c.id },
          data: {
            sort_order: c.sort_order,
            ...(c.category_id !== undefined && { category_id: c.category_id }),
          },
        }),
      ),
    );

    await publish(communityChannel(communityId), ServerEvent.COMMUNITY_UPDATED, {
      type: "channels_reordered",
      community_id: communityId,
    });

    ok(reply, { message: "Channels reordered." });
  });
};

export default categoryRoutes;
