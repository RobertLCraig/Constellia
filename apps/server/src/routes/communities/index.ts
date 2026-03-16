/**
 * Community routes (Tasks 1.5 + 1.6).
 *
 * POST   /api/v1/communities              — create community
 * GET    /api/v1/communities              — list user's communities
 * GET    /api/v1/communities/:id          — get community details
 * PATCH  /api/v1/communities/:id          — update settings (owner only)
 *
 * POST   /api/v1/communities/:id/invites  — generate invite link (owner only)
 * POST   /api/v1/invites/:token/join      — join via invite link
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, requireOwner, PermissionError } from "../../lib/permissions.js";
import { ok, created, err, forbidden, notFound } from "../../lib/response.js";
import { MemberRole } from "@constellia/shared";

const createSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional(),
});

const updateSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(500).nullable().optional(),
});

const communityRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Create community ──
  fastify.post("/", { preHandler }, async (request, reply) => {
    const parse = createSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    const community = await prisma.community.create({
      data: {
        name: parse.data.name,
        description: parse.data.description ?? null,
        owner_id: request.userId,
        members: {
          create: {
            user_id: request.userId,
            role: MemberRole.OWNER,
          },
        },
      },
      select: {
        id: true,
        name: true,
        description: true,
        owner_id: true,
        created_at: true,
      },
    });

    request.log.info({ event: "community.created", community_id: community.id });
    created(reply, { community });
  });

  // ── List communities for authenticated user ──
  fastify.get("/", { preHandler }, async (request, reply) => {
    const memberships = await prisma.communityMember.findMany({
      where: { user_id: request.userId, deleted_at: null },
      include: {
        community: {
          select: {
            id: true,
            name: true,
            description: true,
            owner_id: true,
            created_at: true,
          },
        },
      },
      orderBy: { joined_at: "asc" },
    });

    const communities = memberships
      .filter((m) => m.community.deleted_at === undefined)
      .map((m) => ({
        ...m.community,
        role: m.role,
        joined_at: m.joined_at,
      }));

    ok(reply, { communities });
  });

  // ── Get community details ──
  fastify.get("/:id", { preHandler }, async (request, reply) => {
    const { id } = request.params as { id: string };

    try {
      await requireMembership(request.userId, id);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const community = await prisma.community.findFirst({
      where: { id, deleted_at: null },
      select: {
        id: true,
        name: true,
        description: true,
        owner_id: true,
        created_at: true,
        _count: { select: { members: { where: { deleted_at: null } } } },
      },
    });

    if (!community) { notFound(reply); return; }

    ok(reply, {
      community: {
        ...community,
        member_count: community._count.members,
      },
    });
  });

  // ── Update community settings (owner only) ──
  fastify.patch("/:id", { preHandler }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parse = updateSchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    try {
      await requireOwner(request.userId, id);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const community = await prisma.community.update({
      where: { id },
      data: {
        ...(parse.data.name && { name: parse.data.name }),
        ...(parse.data.description !== undefined && { description: parse.data.description }),
      },
      select: { id: true, name: true, description: true, owner_id: true, created_at: true },
    });

    ok(reply, { community });
  });

  // ── Generate invite link (owner only) ──
  fastify.post("/:id/invites", { preHandler }, async (request, reply) => {
    const { id } = request.params as { id: string };

    try {
      await requireOwner(request.userId, id);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const inviteCode = randomBytes(6).toString("base64url");

    await prisma.community.update({
      where: { id },
      data: { invite_code: inviteCode },
    });

    const inviteUrl = `${(await import("../../lib/env.js")).env.APP_URL}/invite/${inviteCode}`;

    ok(reply, { invite_code: inviteCode, invite_url: inviteUrl });
  });
};

// ── Join via invite link (separate top-level route) ──
export const inviteJoinRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post(
    "/invites/:token/join",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const { token } = request.params as { token: string };

      const community = await prisma.community.findFirst({
        where: { invite_code: token, deleted_at: null },
        select: { id: true, name: true, description: true, owner_id: true },
      });

      if (!community) {
        err(reply, "INVITE_INVALID", "Invalid or expired invite link.", 404);
        return;
      }

      // Check if already a member
      const existing = await prisma.communityMember.findFirst({
        where: {
          community_id: community.id,
          user_id: request.userId,
          deleted_at: null,
        },
      });

      if (existing) {
        ok(reply, { community, already_member: true });
        return;
      }

      await prisma.communityMember.create({
        data: {
          community_id: community.id,
          user_id: request.userId,
          role: MemberRole.MEMBER,
        },
      });

      request.log.info({ event: "community.member.joined", community_id: community.id });

      created(reply, { community, already_member: false });
    },
  );
};

export default communityRoutes;
