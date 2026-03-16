/**
 * POST /api/v1/account/export
 *
 * GDPR Article 20 — Right to Data Portability.
 * Creates a data export job. Worker processes it asynchronously.
 * UI and email notification added in Phase 2.
 */

import type { FastifyPluginAsync } from "fastify";
import { prisma } from "../../lib/prisma.js";
import { created, err } from "../../lib/response.js";
import { ExportStatus, JobEvent } from "@constellia/shared";
import { exportQueue } from "../../queues/index.js";

const exportRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post(
    "/export",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      // Prevent duplicate pending/processing jobs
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
        data: {
          user_id: request.userId,
          status: ExportStatus.PENDING,
        },
        select: {
          id: true,
          status: true,
          requested_at: true,
        },
      });

      // Get user email for the export completion notification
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
    },
  );
};

export default exportRoute;
