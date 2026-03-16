/**
 * Audit log routes (Phase 7).
 *
 * GET /communities/:id/audit-log — paginated audit log (owner + VIEW_AUDIT_LOG permission)
 */

import type { FastifyPluginAsync } from "fastify";
import { prisma } from "../../lib/prisma.js";
import { requireMembership, PermissionError } from "../../lib/permissions.js";
import { ok, forbidden } from "../../lib/response.js";

const auditRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  fastify.get<{ Params: { id: string } }>(
    "/:id/audit-log",
    { preHandler },
    async (request, reply) => {
      const { id: communityId } = request.params;
      const query = request.query as { before?: string; limit?: string; action?: string };
      const limit = Math.min(parseInt(query.limit ?? "50", 10), 100);

      let ctx;
      try { ctx = await requireMembership(request.userId, communityId); }
      catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }
      if (ctx.role !== "owner") { forbidden(reply); return; }

      let cursorDate: Date | undefined;
      if (query.before) {
        const cursor = await prisma.auditLog.findUnique({
          where: { id: query.before },
          select: { created_at: true },
        });
        if (cursor) cursorDate = cursor.created_at;
      }

      const entries = await prisma.auditLog.findMany({
        where: {
          community_id: communityId,
          ...(query.action && { action: query.action }),
          ...(cursorDate && { created_at: { lt: cursorDate } }),
        },
        select: {
          id: true, action: true, actor_id: true, target_type: true,
          target_id: true, changes: true, reason: true, created_at: true,
        },
        orderBy: { created_at: "desc" },
        take: limit,
      });

      // Resolve actor usernames for display
      const actorIds = [...new Set(entries.map((e) => e.actor_id).filter(Boolean))] as string[];
      const actors = actorIds.length > 0
        ? await prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, username: true, display_name: true },
        })
        : [];
      const actorMap = Object.fromEntries(actors.map((a) => [a.id, a]));

      const shaped = entries.map((e) => ({
        ...e,
        actor: e.actor_id ? (actorMap[e.actor_id] ?? { id: e.actor_id, username: "[deleted]", display_name: null }) : null,
      }));

      ok(reply, {
        entries: shaped,
        has_more: entries.length === limit,
        oldest_id: shaped[shaped.length - 1]?.id ?? null,
      });
    },
  );
};

export default auditRoutes;
