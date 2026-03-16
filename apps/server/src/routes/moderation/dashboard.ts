/**
 * Moderation dashboard routes (Phase 7).
 *
 * GET  /communities/:id/moderation/reports             — paginated content reports
 * POST /communities/:id/moderation/reports/:reportId/action — dismiss | escalate | delete_message
 * GET  /communities/:id/members                        — members list with roles
 * GET  /admin/csam-reports                             — CSAM reports (server admin only)
 * POST /admin/csam-reports/:id/action                 — review CSAM report
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { requireOwner, PermissionError } from "../../lib/permissions.js";
import { writeAuditLog } from "../../lib/audit.js";
import { AuditAction } from "@constellia/shared";
import { ok, err, forbidden, notFound } from "../../lib/response.js";

const reportActionSchema = z.object({
  action: z.enum(["dismiss", "delete_message", "escalate"]),
  reason: z.string().max(500).optional(),
});

const dashboardRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Content reports list ──
  fastify.get<{ Params: { id: string } }>(
    "/:id/moderation/reports", { preHandler },
    async (request, reply) => {
      const { id: communityId } = request.params;
      try { await requireOwner(request.userId, communityId); }
      catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

      const query = request.query as { before?: string; limit?: string; status?: string };
      const limit = Math.min(parseInt(query.limit ?? "50", 10), 100);

      let cursorDate: Date | undefined;
      if (query.before) {
        const cursor = await prisma.contentReport.findUnique({ where: { id: query.before }, select: { created_at: true } });
        if (cursor) cursorDate = cursor.created_at;
      }

      const reports = await prisma.contentReport.findMany({
        where: {
          message: { channel: { community_id: communityId } },
          ...(cursorDate && { created_at: { lt: cursorDate } }),
        },
        include: {
          reporter: { select: { id: true, username: true, display_name: true } },
          message:  { select: { id: true, content: true, channel_id: true, author_id: true, created_at: true,
            author: { select: { id: true, username: true } },
          } },
        },
        orderBy: { created_at: "desc" },
        take: limit,
      });

      ok(reply, { reports, has_more: reports.length === limit });
    },
  );

  // ── Report action (dismiss / delete_message / escalate) ──
  fastify.post<{ Params: { id: string; reportId: string } }>(
    "/:id/moderation/reports/:reportId/action", { preHandler },
    async (request, reply) => {
      const { id: communityId, reportId } = request.params;
      try { await requireOwner(request.userId, communityId); }
      catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

      const parse = reportActionSchema.safeParse(request.body);
      if (!parse.success) {
        err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
        return;
      }

      const report = await prisma.contentReport.findFirst({
        where: { id: reportId, message: { channel: { community_id: communityId } } },
        select: { id: true, message_id: true },
      });
      if (!report) { notFound(reply); return; }

      if (parse.data.action === "delete_message") {
        await prisma.message.update({
          where: { id: report.message_id },
          data: { deleted_at: new Date() },
        });
        void writeAuditLog({
          communityId, actorId: request.userId,
          action: AuditAction.DELETE_MESSAGE,
          targetType: "message", targetId: report.message_id,
          reason: parse.data.reason ?? "Actioned via content report",
        });
      }

      // Remove the report regardless of action so it doesn't resurface
      // (ContentReport has no status field; deletion is the resolution state)
      await prisma.contentReport.delete({ where: { id: report.id } });

      ok(reply, { actioned: true, action: parse.data.action });
    },
  );

  // ── Members list with roles ──
  fastify.get<{ Params: { id: string } }>(
    "/:id/members", { preHandler },
    async (request, reply) => {
      const { id: communityId } = request.params;
      try { await requireOwner(request.userId, communityId); }
      catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

      const query = request.query as { limit?: string; offset?: string; q?: string };
      const limit = Math.min(parseInt(query.limit ?? "50", 10), 200);
      const offset = parseInt(query.offset ?? "0", 10);

      const members = await prisma.communityMember.findMany({
        where: {
          community_id: communityId,
          deleted_at: null,
          ...(query.q && {
            user: {
              OR: [
                { username:     { contains: query.q, mode: "insensitive" } },
                { display_name: { contains: query.q, mode: "insensitive" } },
              ],
            },
          }),
        },
        include: {
          user: { select: { id: true, username: true, display_name: true, avatar_url: true } },
        },
        orderBy: { joined_at: "asc" },
        take: limit,
        skip: offset,
      });

      // Fetch custom roles per member
      const memberUserIds = members.map((m) => m.user_id);
      const roleMemberships = await prisma.roleMembership.findMany({
        where: { community_id: communityId, user_id: { in: memberUserIds }, role: { deleted_at: null } },
        include: { role: { select: { id: true, name: true, color: true } } },
      });
      const rolesByUserId: Record<string, Array<{ id: string; name: string; color: string | null }>> = {};
      for (const rm of roleMemberships) {
        (rolesByUserId[rm.user_id] ??= []).push(rm.role);
      }

      const shaped = members.map((m) => ({
        ...m,
        custom_roles: rolesByUserId[m.user_id] ?? [],
      }));

      ok(reply, { members: shaped, total: shaped.length, offset, limit });
    },
  );
};

export default dashboardRoutes;
