/**
 * Auto-moderation rule management routes (Phase 8C).
 *
 * GET    /api/v1/communities/:communityId/automod        — list rules
 * POST   /api/v1/communities/:communityId/automod        — create rule
 * PATCH  /api/v1/communities/:communityId/automod/:id    — update rule
 * DELETE /api/v1/communities/:communityId/automod/:id    — delete rule
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireModerator, PermissionError } from "../../lib/permissions.js";
import { ok, created, err, forbidden, notFound } from "../../lib/response.js";

const VALID_TYPES = ["keyword_filter", "spam_detect", "invite_links", "caps_filter"] as const;
const VALID_ACTIONS = ["delete", "warn", "mute", "log"] as const;

const createSchema = z.object({
  name: z.string().min(1).max(100),
  rule_type: z.enum(VALID_TYPES),
  config: z.record(z.unknown()),
  action: z.enum(VALID_ACTIONS),
  enabled: z.boolean().optional(),
});

const updateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  config: z.record(z.unknown()).optional(),
  action: z.enum(VALID_ACTIONS).optional(),
  enabled: z.boolean().optional(),
});

const automodRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── List rules ──
  fastify.get("/:communityId/automod", { preHandler }, async (request, reply) => {
    const { communityId } = request.params as { communityId: string };

    try {
      await requireModerator(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const rules = await prisma.autoModRule.findMany({
      where: { community_id: communityId },
      orderBy: { created_at: "asc" },
    });

    ok(reply, { rules });
  });

  // ── Create rule ──
  fastify.post("/:communityId/automod", { preHandler }, async (request, reply) => {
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

    const rule = await prisma.autoModRule.create({
      data: {
        community_id: communityId,
        name: parse.data.name,
        rule_type: parse.data.rule_type,
        config: parse.data.config,
        action: parse.data.action,
        enabled: parse.data.enabled ?? true,
        created_by: request.userId,
      },
    });

    request.log.info({ event: "automod.rule_created", rule_id: rule.id, community_id: communityId });
    created(reply, { rule });
  });

  // ── Update rule ──
  fastify.patch("/:communityId/automod/:ruleId", { preHandler }, async (request, reply) => {
    const { communityId, ruleId } = request.params as { communityId: string; ruleId: string };
    const parse = updateSchema.safeParse(request.body);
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

    const existing = await prisma.autoModRule.findFirst({
      where: { id: ruleId, community_id: communityId },
    });
    if (!existing) { notFound(reply); return; }

    const rule = await prisma.autoModRule.update({
      where: { id: ruleId },
      data: {
        ...(parse.data.name !== undefined && { name: parse.data.name }),
        ...(parse.data.config !== undefined && { config: parse.data.config }),
        ...(parse.data.action !== undefined && { action: parse.data.action }),
        ...(parse.data.enabled !== undefined && { enabled: parse.data.enabled }),
      },
    });

    request.log.info({ event: "automod.rule_updated", rule_id: ruleId });
    ok(reply, { rule });
  });

  // ── Delete rule ──
  fastify.delete("/:communityId/automod/:ruleId", { preHandler }, async (request, reply) => {
    const { communityId, ruleId } = request.params as { communityId: string; ruleId: string };

    try {
      await requireModerator(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const existing = await prisma.autoModRule.findFirst({
      where: { id: ruleId, community_id: communityId },
    });
    if (!existing) { notFound(reply); return; }

    await prisma.autoModRule.delete({ where: { id: ruleId } });

    request.log.info({ event: "automod.rule_deleted", rule_id: ruleId });
    ok(reply, { message: "Rule deleted." });
  });
};

export default automodRoutes;
