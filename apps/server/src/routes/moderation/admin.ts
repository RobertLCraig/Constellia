/**
 * Admin-only routes (Phase 7).
 * Protected by ADMIN_SECRET header — not tied to any community.
 *
 * GET  /admin/csam-reports          — list CSAM reports
 * POST /admin/csam-reports/:id/action — review a CSAM report
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ok, err, notFound } from "../../lib/response.js";
import { env } from "../../lib/env.js";

const csamActionSchema = z.object({
  status: z.enum(["reviewed", "actioned", "false_positive"]),
  notes:  z.string().max(1000).optional(),
});

function requireAdmin(secret: string | string[] | undefined): boolean {
  return !!env.ADMIN_SECRET && secret === env.ADMIN_SECRET;
}

const adminRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get("/csam-reports", {}, async (request, reply) => {
    if (!requireAdmin(request.headers["x-admin-secret"])) {
      reply.code(403).send({ success: false, data: null, error: { code: "FORBIDDEN" }, meta: null });
      return;
    }

    const query = request.query as { status?: string; limit?: string };
    const limit = Math.min(parseInt(query.limit ?? "50", 10), 100);

    const reports = await prisma.csamReport.findMany({
      where: { ...(query.status && { status: query.status }) },
      orderBy: { created_at: "desc" },
      take: limit,
    });
    ok(reply, { reports });
  });

  fastify.post<{ Params: { reportId: string } }>(
    "/csam-reports/:reportId/action", {},
    async (request, reply) => {
      if (!requireAdmin(request.headers["x-admin-secret"])) {
        reply.code(403).send({ success: false, data: null, error: { code: "FORBIDDEN" }, meta: null });
        return;
      }

      const parse = csamActionSchema.safeParse(request.body);
      if (!parse.success) {
        err(reply, "VALIDATION_ERROR", parse.error.errors[0]?.message ?? "Validation error", 422);
        return;
      }

      const report = await prisma.csamReport.findUnique({ where: { id: request.params.reportId } });
      if (!report) { notFound(reply); return; }

      await prisma.csamReport.update({
        where: { id: report.id },
        data: { status: parse.data.status, notes: parse.data.notes ?? null, reviewed_at: new Date() },
      });
      ok(reply, { updated: true });
    },
  );
};

export default adminRoutes;
