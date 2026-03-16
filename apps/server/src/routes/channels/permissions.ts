/**
 * Channel permission override routes (Phase 4).
 *
 * GET  /api/v1/communities/:communityId/channels/:channelId/permissions
 *   — Returns current overrides for member + moderator roles.
 *   — Accessible by community owner only.
 *
 * PUT  /api/v1/communities/:communityId/channels/:channelId/permissions
 *   — Upserts allow/deny arrays for a role.
 *   — Owner only.
 *
 * Roles: "member" | "moderator"
 * Permissions: SEND_MESSAGES | READ_MESSAGES | MANAGE_MESSAGES | MANAGE_CHANNEL | ATTACH_FILES
 *
 * Default behaviour (no override row): see lib/permissions.ts DEFAULT_ALLOW.
 * Owner always has all permissions regardless of overrides.
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireOwner, PermissionError } from "../../lib/permissions.js";
import { ok, err, forbidden, notFound } from "../../lib/response.js";
import { ChannelPermission, MemberRole } from "@constellia/shared";

const ALL_PERMISSIONS = Object.values(ChannelPermission);

const putSchema = z.object({
  role: z.enum([MemberRole.MEMBER, MemberRole.MODERATOR]),
  allow: z.array(z.nativeEnum(ChannelPermission)).default([]),
  deny: z.array(z.nativeEnum(ChannelPermission)).default([]),
}).refine(
  (d) => {
    // A permission cannot be in both allow and deny
    const allowSet = new Set(d.allow);
    return !d.deny.some((p) => allowSet.has(p));
  },
  { message: "A permission cannot appear in both allow and deny." },
);

const channelPermissionRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Get permissions for a channel ──
  fastify.get(
    "/:communityId/channels/:channelId/permissions",
    { preHandler },
    async (request, reply) => {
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

      const channel = await prisma.channel.findFirst({
        where: { id: channelId, community_id: communityId, deleted_at: null },
        select: { id: true },
      });
      if (!channel) { notFound(reply); return; }

      const rows = await prisma.channelPermissionOverride.findMany({
        where: { channel_id: channelId },
        select: { role: true, allow: true, deny: true },
      });

      // Return a complete picture — include defaults for roles without override rows
      const overrides = [MemberRole.MEMBER, MemberRole.MODERATOR].map((role) => {
        const row = rows.find((r) => r.role === role);
        return {
          role,
          allow: (row?.allow as ChannelPermission[]) ?? [],
          deny: (row?.deny as ChannelPermission[]) ?? [],
          all_permissions: ALL_PERMISSIONS,
        };
      });

      ok(reply, { overrides });
    },
  );

  // ── Upsert permission override for a role ──
  fastify.put(
    "/:communityId/channels/:channelId/permissions",
    { preHandler },
    async (request, reply) => {
      const { communityId, channelId } = request.params as {
        communityId: string;
        channelId: string;
      };

      const parse = putSchema.safeParse(request.body);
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

      const channel = await prisma.channel.findFirst({
        where: { id: channelId, community_id: communityId, deleted_at: null },
        select: { id: true },
      });
      if (!channel) { notFound(reply); return; }

      const { role, allow, deny } = parse.data;

      const override = await prisma.channelPermissionOverride.upsert({
        where: { channel_id_role: { channel_id: channelId, role } },
        create: { channel_id: channelId, role, allow, deny },
        update: { allow, deny },
        select: { role: true, allow: true, deny: true },
      });

      ok(reply, { override });
    },
  );
};

export default channelPermissionRoutes;
