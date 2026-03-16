/**
 * Invite routes — Phase 2 (expiry, max uses, revocation).
 *
 * POST   /api/v1/communities/:id/invites          — create invite (owner)
 * GET    /api/v1/communities/:id/invites          — list invites (owner)
 * DELETE /api/v1/communities/:id/invites/:code    — revoke invite (owner)
 * POST   /api/v1/invites/:code/join               — join via invite (replaces Phase 1 route)
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { requireOwner, requireMembership, PermissionError } from "../../lib/permissions.js";
import { ok, created, err, forbidden, notFound } from "../../lib/response.js";
import { MemberRole } from "@constellia/shared";
import { env } from "../../lib/env.js";
import { logModerationAction } from "./moderation.js";

const createInviteSchema = z.object({
  max_uses: z.number().int().min(1).max(10_000).nullable().optional(),
  expires_in_hours: z.number().int().min(1).max(168).nullable().optional(), // 1h–7d
});

export const inviteRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Create invite ──
  fastify.post("/:id/invites", { preHandler }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parse = createInviteSchema.safeParse(request.body ?? {});
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    try { await requireOwner(request.userId, id); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    const code = randomBytes(6).toString("base64url");
    const expiresAt = parse.data.expires_in_hours
      ? new Date(Date.now() + parse.data.expires_in_hours * 3_600_000)
      : null;

    const invite = await prisma.invite.create({
      data: {
        community_id: id,
        created_by: request.userId,
        code,
        max_uses: parse.data.max_uses ?? null,
        expires_at: expiresAt,
      },
      select: { id: true, code: true, max_uses: true, use_count: true, expires_at: true, created_at: true },
    });

    const inviteUrl = `${env.APP_URL}/invite/${code}`;
    request.log.info({ event: "invite.created", invite_id: invite.id });
    created(reply, { invite: { ...invite, invite_url: inviteUrl } });
  });

  // ── List invites (owner) ──
  fastify.get("/:id/invites", { preHandler }, async (request, reply) => {
    const { id } = request.params as { id: string };

    try { await requireOwner(request.userId, id); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    const invites = await prisma.invite.findMany({
      where: { community_id: id, revoked: false },
      select: { id: true, code: true, max_uses: true, use_count: true, expires_at: true, created_at: true },
      orderBy: { created_at: "desc" },
    });

    const invitesWithUrl = invites.map((inv) => ({
      ...inv,
      invite_url: `${env.APP_URL}/invite/${inv.code}`,
      expired: inv.expires_at ? inv.expires_at < new Date() : false,
      exhausted: inv.max_uses !== null && inv.use_count >= inv.max_uses,
    }));

    ok(reply, { invites: invitesWithUrl });
  });

  // ── Revoke invite (owner) ──
  fastify.delete("/:id/invites/:code", { preHandler }, async (request, reply) => {
    const { id, code } = request.params as { id: string; code: string };

    try { await requireOwner(request.userId, id); }
    catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

    const invite = await prisma.invite.findFirst({
      where: { code, community_id: id, revoked: false },
    });
    if (!invite) { notFound(reply); return; }

    await prisma.invite.update({ where: { id: invite.id }, data: { revoked: true } });

    await logModerationAction({
      community_id: id,
      actor_id: request.userId,
      action: "invite_revoke",
      metadata: { invite_code: code },
    });

    request.log.info({ event: "invite.revoked", invite_id: invite.id });
    ok(reply, { message: "Invite revoked." });
  });
};

// ── Join via invite ────────────────────────────────────────────────────────

export const inviteJoinRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post(
    "/invites/:code/join",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const { code } = request.params as { code: string };

      const invite = await prisma.invite.findFirst({
        where: { code, revoked: false },
        select: {
          id: true,
          community_id: true,
          max_uses: true,
          use_count: true,
          expires_at: true,
        },
      });

      if (!invite) {
        err(reply, "INVITE_INVALID", "Invalid or expired invite link.", 404);
        return;
      }

      // Check expiry
      if (invite.expires_at && invite.expires_at < new Date()) {
        err(reply, "INVITE_EXPIRED", "This invite link has expired.", 410);
        return;
      }

      // Check max uses
      if (invite.max_uses !== null && invite.use_count >= invite.max_uses) {
        err(reply, "INVITE_EXHAUSTED", "This invite link has reached its maximum uses.", 410);
        return;
      }

      // Check if already a member
      const existing = await prisma.communityMember.findFirst({
        where: { community_id: invite.community_id, user_id: request.userId, deleted_at: null },
      });

      if (existing) {
        const community = await prisma.community.findUnique({
          where: { id: invite.community_id },
          select: { id: true, name: true, description: true, owner_id: true },
        });
        ok(reply, { community, already_member: true });
        return;
      }

      // Check for active ban
      const ban = await prisma.communityMember.findFirst({
        where: { community_id: invite.community_id, user_id: request.userId, banned: true },
      });
      if (ban) {
        err(reply, "INVITE_BANNED", "You are banned from this community.", 403);
        return;
      }

      const [community] = await prisma.$transaction([
        prisma.community.findUniqueOrThrow({
          where: { id: invite.community_id },
          select: { id: true, name: true, description: true, owner_id: true },
        }),
        prisma.communityMember.create({
          data: { community_id: invite.community_id, user_id: request.userId, role: MemberRole.MEMBER },
        }),
        // Increment use_count atomically
        prisma.invite.update({
          where: { id: invite.id },
          data: { use_count: { increment: 1 } },
        }),
      ]);

      request.log.info({ event: "community.member.joined", community_id: invite.community_id });
      created(reply, { community, already_member: false });
    },
  );
};
