/**
 * Moderation routes — Phase 2 (kick, ban, unban, moderation log).
 *
 * POST   /api/v1/communities/:id/members/:userId/kick   — remove member
 * POST   /api/v1/communities/:id/members/:userId/ban    — ban member
 * POST   /api/v1/communities/:id/members/:userId/unban  — unban
 * GET    /api/v1/communities/:id/moderation/log         — audit log (owner)
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireOwner, PermissionError } from "../../lib/permissions.js";
import { ok, err, forbidden, notFound } from "../../lib/response.js";
import { publish, communityChannel } from "../../ws/pubsub.js";
import { ServerEvent, AuditAction } from "@constellia/shared";
import { writeAuditLog } from "../../lib/audit.js";

const banSchema = z.object({
  reason: z.string().max(500).optional(),
});

// ── Helper: write a moderation log entry ──────────────────────────────────

export async function logModerationAction(opts: {
  community_id: string;
  actor_id: string | null;
  target_id?: string | null;
  action: string;
  reason?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await prisma.moderationLog.create({
    data: {
      community_id: opts.community_id,
      actor_id: opts.actor_id,
      target_id: opts.target_id ?? null,
      action: opts.action,
      reason: opts.reason ?? null,
      metadata: opts.metadata ?? undefined,
    },
  });
}

// ── Routes ────────────────────────────────────────────────────────────────

const moderationRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Kick (remove from community, not banned — can rejoin) ──
  fastify.post("/:id/members/:targetId/kick", { preHandler }, async (request, reply) => {
    const { id, targetId } = request.params as { id: string; targetId: string };

    try { await requireOwner(request.userId, id); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    if (targetId === request.userId) {
      err(reply, "CANNOT_MODERATE_SELF", "You cannot kick yourself.", 400);
      return;
    }

    const member = await prisma.communityMember.findFirst({
      where: { community_id: id, user_id: targetId, deleted_at: null },
    });
    if (!member) { notFound(reply); return; }

    await prisma.communityMember.update({
      where: { id: member.id },
      data: { deleted_at: new Date() },
    });

    await logModerationAction({ community_id: id, actor_id: request.userId, target_id: targetId, action: "kick" });
    void writeAuditLog({ communityId: id, actorId: request.userId, action: AuditAction.KICK_MEMBER, targetType: "member", targetId });

    await publish(communityChannel(id), ServerEvent.MEMBER_LEFT, {
      user_id: targetId,
      community_id: id,
      reason: "kicked",
    });

    request.log.info({ event: "member.kicked", community_id: id, target_id: targetId });
    ok(reply, { message: "Member kicked." });
  });

  // ── Ban ──
  fastify.post("/:id/members/:targetId/ban", { preHandler }, async (request, reply) => {
    const { id, targetId } = request.params as { id: string; targetId: string };
    const parse = banSchema.safeParse(request.body ?? {});
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    try { await requireOwner(request.userId, id); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    if (targetId === request.userId) {
      err(reply, "CANNOT_MODERATE_SELF", "You cannot ban yourself.", 400);
      return;
    }

    // Upsert: if member record exists, mark banned; if not (pre-emptive ban), create
    await prisma.communityMember.upsert({
      where: { community_id_user_id: { community_id: id, user_id: targetId } },
      update: {
        banned: true,
        banned_at: new Date(),
        banned_by: request.userId,
        ban_reason: parse.data.reason ?? null,
        deleted_at: new Date(), // Remove from community
      },
      create: {
        community_id: id,
        user_id: targetId,
        role: "member",
        banned: true,
        banned_at: new Date(),
        banned_by: request.userId,
        ban_reason: parse.data.reason ?? null,
        deleted_at: new Date(),
      },
    });

    await logModerationAction({ community_id: id, actor_id: request.userId, target_id: targetId, action: "ban", reason: parse.data.reason });
    void writeAuditLog({ communityId: id, actorId: request.userId, action: AuditAction.BAN_MEMBER, targetType: "member", targetId, reason: parse.data.reason });

    await publish(communityChannel(id), ServerEvent.MEMBER_LEFT, {
      user_id: targetId,
      community_id: id,
      reason: "banned",
    });

    request.log.info({ event: "member.banned", community_id: id, target_id: targetId });
    ok(reply, { message: "Member banned." });
  });

  // ── Unban ──
  fastify.post("/:id/members/:targetId/unban", { preHandler }, async (request, reply) => {
    const { id, targetId } = request.params as { id: string; targetId: string };

    try { await requireOwner(request.userId, id); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    const member = await prisma.communityMember.findFirst({
      where: { community_id: id, user_id: targetId, banned: true },
    });
    if (!member) { notFound(reply); return; }

    await prisma.communityMember.update({
      where: { id: member.id },
      data: { banned: false, banned_at: null, banned_by: null, ban_reason: null, deleted_at: null },
    });

    await logModerationAction({ community_id: id, actor_id: request.userId, target_id: targetId, action: "unban" });
    void writeAuditLog({ communityId: id, actorId: request.userId, action: AuditAction.UNBAN_MEMBER, targetType: "member", targetId });

    request.log.info({ event: "member.unbanned", community_id: id, target_id: targetId });
    ok(reply, { message: "Member unbanned." });
  });

  // ── Moderation log (owner only, most recent 100) ──
  fastify.get("/:id/moderation/log", { preHandler }, async (request, reply) => {
    const { id } = request.params as { id: string };

    try { await requireOwner(request.userId, id); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    const logs = await prisma.moderationLog.findMany({
      where: { community_id: id },
      orderBy: { created_at: "desc" },
      take: 100,
    });

    ok(reply, { logs });
  });
};

export default moderationRoutes;
