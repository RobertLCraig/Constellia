import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, PermissionError } from "../../lib/permissions.js";
import { ok, err, forbidden } from "../../lib/response.js";
import { publish, communityChannel } from "../../ws/pubsub.js";
import { ServerEvent } from "@constellia/shared";

const nicknameSchema = z.object({
  nickname: z.string().min(1).max(50).nullable().optional(),
});

const memberRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Get own membership info ──
  fastify.get("/:communityId/members/me", { preHandler }, async (request, reply) => {
    const { communityId } = request.params as { communityId: string };

    try {
      await requireMembership(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const membership = await prisma.communityMember.findUnique({
      where: {
        community_id_user_id: {
          community_id: communityId,
          user_id: request.userId,
        },
      },
      select: {
        id: true,
        community_id: true,
        user_id: true,
        nickname: true,
        role: true,
        joined_at: true,
      },
    });

    ok(reply, membership);
  });

  // ── Update your nickname in a community ──
  fastify.patch("/:communityId/members/me/nickname", { preHandler }, async (request, reply) => {
    const { communityId } = request.params as { communityId: string };
    const parse = nicknameSchema.safeParse(request.body);
    
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
      return;
    }

    try {
      await requireMembership(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) {
        forbidden(reply);
        return;
      }
      throw e;
    }

    const membership = await prisma.communityMember.update({
      where: {
        community_id_user_id: {
          community_id: communityId,
          user_id: request.userId,
        },
      },
      data: {
        nickname: parse.data.nickname ?? null,
      },
      select: {
        id: true,
        community_id: true,
        user_id: true,
        nickname: true,
      },
    });

    // Broadcast nickname change to all community members
    void publish(communityChannel(communityId), ServerEvent.MEMBER_UPDATED, {
      community_id: communityId,
      user_id: request.userId,
      nickname: membership.nickname,
    });

    ok(reply, { member: membership });
  });

  // ── List all members in a community ──
  fastify.get("/:communityId/members", { preHandler }, async (request, reply) => {
    const { communityId } = request.params as { communityId: string };

    try {
      await requireMembership(request.userId, communityId);
    } catch (e) {
      if (e instanceof PermissionError) { forbidden(reply); return; }
      throw e;
    }

    const members = await prisma.communityMember.findMany({
      where: {
        community_id: communityId,
        deleted_at: null,
      },
      select: {
        id: true,
        user_id: true,
        nickname: true,
        role: true,
        joined_at: true,
        user: {
          select: {
            id: true,
            username: true,
            display_name: true,
            avatar_url: true,
            status_text: true,
            status_emoji: true,
          },
        },
      },
      orderBy: [
        { role: "asc" }, // owner < moderator < member
        { joined_at: "asc" },
      ],
    });

    // Fetch custom roles per member
    const memberUserIds = members.map((m: { user_id: string }) => m.user_id);
    const roleMemberships = await prisma.roleMembership.findMany({
      where: { community_id: communityId, user_id: { in: memberUserIds }, role: { deleted_at: null } },
      include: { role: { select: { id: true, name: true, color: true } } },
    });
    const rolesByUserId: Record<string, Array<{ id: string; name: string; color: string | null }>> = {};
    for (const rm of roleMemberships) {
      (rolesByUserId[rm.user_id] ??= []).push(rm.role);
    }

    const shaped = members.map((m: any) => ({
      ...m,
      custom_roles: rolesByUserId[m.user_id] ?? [],
    }));

    ok(reply, { members: shaped });
  });
};

export default memberRoutes;
