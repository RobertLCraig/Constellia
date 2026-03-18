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
import { requireOwner, requireModerator, PermissionError } from "../../lib/permissions.js";
import { writeAuditLog } from "../../lib/audit.js";
import { AuditAction } from "@constellia/shared";
import { ok, err, forbidden, notFound } from "../../lib/response.js";
import { getMultiPresence } from "../../ws/presence.js";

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


  // ── Community Stats (Phase 12) ──
  fastify.get<{ Params: { id: string } }>(
    "/:id/stats", { preHandler },
    async (request, reply) => {
      const { id: communityId } = request.params;
      try { await requireModerator(request.userId, communityId); }
      catch (e) { if (e instanceof PermissionError) { forbidden(reply); return; } throw e; }

      const now = new Date();
      const day = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const week = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

      // Run queries in parallel
      const [memberCount, channels, messages24h, messages7d, members] = await Promise.all([
        prisma.communityMember.count({
          where: { community_id: communityId, deleted_at: null },
        }),
        prisma.channel.findMany({
          where: { community_id: communityId, deleted_at: null },
          select: { id: true, name: true, type: true },
        }),
        prisma.message.count({
          where: {
            channel: { community_id: communityId },
            created_at: { gte: day },
            deleted_at: null,
          },
        }),
        prisma.message.count({
          where: {
            channel: { community_id: communityId },
            created_at: { gte: week },
            deleted_at: null,
          },
        }),
        prisma.communityMember.findMany({
          where: { community_id: communityId, deleted_at: null },
          select: { user_id: true },
        }),
      ]);

      // Get online count via presence
      const memberIds = members.map((m: any) => m.user_id);
      const presenceMap = await getMultiPresence(memberIds);
      const onlineCount = Object.values(presenceMap).filter((s) => s === "online" || s === "idle").length;

      // Top channels by message count (7d)
      const channelIds = channels.map((c: any) => c.id);
      const topChannelsRaw = await prisma.message.groupBy({
        by: ["channel_id"],
        where: {
          channel_id: { in: channelIds },
          created_at: { gte: week },
          deleted_at: null,
        },
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
        take: 5,
      });

      const channelMap = new Map(channels.map((c: { id: string; name: string; type: string }) => [c.id, c]));
      const topChannels = topChannelsRaw.map((row: { channel_id: string; _count: { id: number } }) => ({
        id: row.channel_id,
        name: (channelMap.get(row.channel_id) as any)?.name ?? "unknown",
        type: (channelMap.get(row.channel_id) as any)?.type ?? "text",
        message_count_7d: row._count.id,
      }));

      ok(reply, {
        member_count: memberCount,
        online_count: onlineCount,
        channel_count: channels.length,
        message_count_24h: messages24h,
        message_count_7d: messages7d,
        top_channels: topChannels,
      });
    },
  );
};

export default dashboardRoutes;
