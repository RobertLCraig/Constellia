/**
 * Data export BullMQ worker.
 *
 * Processes DATA_EXPORT_REQUESTED jobs:
 * 1. Fetch all user data (profile, messages, communities)
 * 2. Serialise to JSON
 * 3. Store on disk / object storage (MVP: JSON file at DATA_EXPORT_PATH)
 * 4. Update DataExportJob status → complete + store download URL
 * 5. Email user with download link
 *
 * GDPR Article 20 compliance: portable, machine-readable format.
 */

import { Worker, type Job } from "bullmq";
import { redis } from "../lib/redis.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { QUEUE_EXPORT, ExportStatus } from "@constellia/shared";
import { emailQueue } from "../queues/index.js";
import { env } from "../lib/env.js";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

interface ExportJobData {
  job_id: string;
  user_id: string;
  email: string;
}

export function startExportWorker(): Worker {
  const worker = new Worker(
    QUEUE_EXPORT,
    async (job: Job) => {
      const { job_id, user_id, email } = job.data as ExportJobData;

      // Mark as processing
      await prisma.dataExportJob.update({
        where: { id: job_id },
        data: { status: ExportStatus.PROCESSING },
      });

      try {
        // Collect user data
        const [user, memberships, messages] = await Promise.all([
          prisma.user.findUnique({
            where: { id: user_id },
            select: {
              id: true,
              email: true,
              username: true,
              display_name: true,
              locale: true,
              timezone: true,
              created_at: true,
            },
          }),
          prisma.communityMember.findMany({
            where: { user_id, deleted_at: null },
            select: { community_id: true, role: true, joined_at: true },
          }),
          prisma.message.findMany({
            where: { author_id: user_id, deleted_at: null },
            select: { id: true, channel_id: true, content: true, created_at: true },
            orderBy: { created_at: "asc" },
          }),
        ]);

        const exportPayload = JSON.stringify({ user, memberships, messages }, null, 2);
        const fileSizeBytes = BigInt(Buffer.byteLength(exportPayload, "utf8"));

        // Write to STORAGE_PATH/exports/<job_id>.json
        const exportDir = join(env.STORAGE_PATH, "exports");
        mkdirSync(exportDir, { recursive: true });
        const filePath = join(exportDir, `${job_id}.json`);
        writeFileSync(filePath, exportPayload, "utf8");

        await prisma.dataExportJob.update({
          where: { id: job_id },
          data: {
            status: ExportStatus.COMPLETE,
            completed_at: new Date(),
            file_path: filePath,
            file_size_bytes: fileSizeBytes,
          },
        });

        // Queue notification email
        await emailQueue.add("EMAIL_SEND", {
          to: email,
          template: "export-ready",
          data: { export_size: String(fileSizeBytes) },
        });

        logger.info({ event: "export.complete", job_id, user_id }, "Data export complete");
      } catch (err) {
        await prisma.dataExportJob.update({
          where: { id: job_id },
          data: { status: ExportStatus.FAILED },
        });
        throw err; // Re-throw so BullMQ records the failure
      }
    },
    {
      connection: redis,
      concurrency: 2, // Export jobs are DB-intensive
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: "exponential", delay: 10000 },
      },
    },
  );

  worker.on("failed", (job, err) => {
    logger.error(
      { event: "export_worker.job_failed", job_id: (job?.data as ExportJobData | undefined)?.job_id, error: err.message },
      "Export job failed",
    );
  });

  worker.on("error", (err) => {
    logger.error({ event: "export_worker.error", error: err.message }, "Export worker error");
  });

  return worker;
}
