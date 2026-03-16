/**
 * Email BullMQ worker.
 *
 * Processes EMAIL_SEND jobs queued by other workers.
 * Failures are retried up to 3 times with exponential backoff.
 * After exhausting retries, jobs land in the dead-letter set.
 */

import { Worker, type Job } from "bullmq";
import { redis } from "../lib/redis.js";
import { logger } from "../lib/logger.js";
import { QUEUE_EMAIL } from "@constellia/shared";
import { EmailService } from "../services/email.js";

const emailService = new EmailService();

interface EmailJobData {
  to: string;
  template: string;
  data: Record<string, string>;
  locale?: string;
}

export function startEmailWorker(): Worker {
  const worker = new Worker(
    QUEUE_EMAIL,
    async (job: Job) => {
      const { to, template, data, locale } = job.data as EmailJobData;
      await emailService.send({ to, templateName: template, data, locale });
    },
    {
      connection: redis,
      concurrency: 5,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
      },
    },
  );

  worker.on("failed", (job, err) => {
    logger.error(
      { event: "email_worker.job_failed", to: (job?.data as EmailJobData | undefined)?.to, error: err.message },
      "Email job failed after retries",
    );
  });

  worker.on("error", (err) => {
    logger.error({ event: "email_worker.error", error: err.message }, "Email worker error");
  });

  return worker;
}
