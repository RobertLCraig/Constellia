/**
 * Account export routes — GDPR Article 20 (Right to Data Portability).
 *
 * POST /api/v1/account/export              — request a new export
 * GET  /api/v1/account/export              — list user's export jobs
 * GET  /api/v1/account/export/:token/download — download a completed export
 */

import { createReadStream } from "node:fs";
import type { FastifyPluginAsync } from "fastify";
import { prisma } from "../../lib/prisma.js";
import { ok, created, err } from "../../lib/response.js";
import { ExportStatus, JobEvent } from "@constellia/shared";
import { exportQueue } from "../../queues/index.js";

const exportRoute: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // ── Request export ──
  fastify.post("/export", { preHandler }, async (request, reply) => {
    const existing = await prisma.dataExportJob.findFirst({
      where: {
        user_id: request.userId,
        status: { in: [ExportStatus.PENDING, ExportStatus.PROCESSING] },
      },
    });

    if (existing) {
      err(reply, "EXPORT_ALREADY_PENDING", "An export is already in progress.", 409);
      return;
    }

    const job = await prisma.dataExportJob.create({
      data: { user_id: request.userId, status: ExportStatus.PENDING },
      select: { id: true, status: true, requested_at: true },
    });

    const user = await prisma.user.findUnique({
      where: { id: request.userId },
      select: { email: true },
    });

    await exportQueue.add(JobEvent.DATA_EXPORT_REQUESTED, {
      job_id: job.id,
      user_id: request.userId,
      email: user?.email ?? "",
    });

    request.log.info({ event: "account.export.requested", job_id: job.id });

    created(reply, {
      export_job: {
        id: job.id,
        status: job.status,
        requested_at: job.requested_at.toISOString(),
      },
      message: "Your data export has been queued. You will be notified when it is ready.",
    });
  });

  // ── List export jobs ──
  fastify.get("/export", { preHandler }, async (request, reply) => {
    const jobs = await prisma.dataExportJob.findMany({
      where: { user_id: request.userId },
      select: {
        id: true,
        status: true,
        requested_at: true,
        completed_at: true,
        file_size_bytes: true,
        expires_at: true,
        download_token: true,
      },
      orderBy: { requested_at: "desc" },
      take: 10,
    });

    ok(reply, {
      export_jobs: jobs.map((j) => ({
        id: j.id,
        status: j.status,
        requested_at: j.requested_at.toISOString(),
        completed_at: j.completed_at?.toISOString() ?? null,
        file_size_bytes: j.file_size_bytes?.toString() ?? null,
        expires_at: j.expires_at?.toISOString() ?? null,
        // Only expose download token when complete and not expired
        download_token:
          j.status === ExportStatus.COMPLETE && (!j.expires_at || j.expires_at > new Date())
            ? j.download_token
            : null,
      })),
    });
  });

  // ── Download export file ──
  fastify.get("/export/:downloadToken/download", { preHandler }, async (request, reply) => {
    const { downloadToken } = request.params as { downloadToken: string };

    const job = await prisma.dataExportJob.findFirst({
      where: {
        download_token: downloadToken,
        user_id: request.userId,
        status: ExportStatus.COMPLETE,
      },
    });

    if (!job) {
      err(reply, "EXPORT_NOT_FOUND", "Export not found or not ready.", 404);
      return;
    }

    if (job.expires_at && job.expires_at < new Date()) {
      err(reply, "EXPORT_EXPIRED", "This export link has expired.", 410);
      return;
    }

    if (!job.file_path) {
      err(reply, "EXPORT_NO_FILE", "Export file not available.", 404);
      return;
    }

    try {
      void reply.header("Content-Type", "application/json");
      void reply.header(
        "Content-Disposition",
        `attachment; filename="constellia-export-${job.id}.json"`,
      );
      if (job.file_size_bytes) {
        void reply.header("Content-Length", job.file_size_bytes.toString());
      }
      return reply.send(createReadStream(job.file_path));
    } catch {
      err(reply, "EXPORT_FILE_MISSING", "Export file not found on server.", 500);
    }
  });
};

export default exportRoute;
