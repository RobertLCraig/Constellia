/**
 * Main BullMQ worker.
 *
 * Processes jobs from the QUEUE_MAIN queue:
 * - MESSAGE_CREATED  → fan-out to mention notifications, future push/email
 * - MEMBER_JOINED    → welcome email scaffold
 * - MEMBER_LEFT      → cleanup scaffold
 * - ACCOUNT_DELETED  → post-deletion audit scaffold
 * - DATA_EXPORT_REQUESTED → handled by export worker
 */

import { Worker, type Job } from "bullmq";
import { redis } from "../lib/redis.js";
import { logger } from "../lib/logger.js";
import { QUEUE_MAIN, JobEvent } from "@constellia/shared";
import { emailQueue, pushQueue } from "../queues/index.js";
import { prisma } from "../lib/prisma.js";

export function startMainWorker(): Worker {
  const worker = new Worker(
    QUEUE_MAIN,
    async (job: Job) => {
      switch (job.name) {
        case JobEvent.MESSAGE_CREATED: {
          const msgData = job.data as {
            message_id: string;
            channel_id: string;
            author_id: string;
            community_id: string;
            content: string;
          };

          // Fan-out push notifications to all online community members except the author
          const members = await prisma.communityMember.findMany({
            where: {
              community_id: msgData.community_id,
              deleted_at: null,
              banned: false,
              user_id: { not: msgData.author_id },
            },
            select: { user_id: true },
          });

          // Check which members have push tokens registered
          const memberIds = members.map((m) => m.user_id);
          if (memberIds.length > 0) {
            const tokenOwners = await prisma.pushToken.findMany({
              where: { user_id: { in: memberIds } },
              select: { user_id: true },
              distinct: ["user_id"],
            });

            const preview =
              msgData.content.length > 80
                ? `${msgData.content.slice(0, 77)}…`
                : msgData.content;

            for (const { user_id } of tokenOwners) {
              await pushQueue.add(JobEvent.PUSH_SEND, {
                user_id,
                title: "New message",
                body: preview,
                data: {
                  channel_id: msgData.channel_id,
                  community_id: msgData.community_id,
                },
              });
            }
          }

          logger.debug(
            { event: "worker.message_created", message_id: msgData.message_id },
            "Processing MESSAGE_CREATED job",
          );
          break;
        }

        case JobEvent.MEMBER_JOINED: {
          const data = job.data as { user_id: string; community_id: string; email: string };
          // Queue a welcome email
          await emailQueue.add(JobEvent.EMAIL_SEND, {
            to: data.email,
            template: "welcome",
            data: { community_id: data.community_id },
          });
          break;
        }

        case JobEvent.ACCOUNT_DELETED:
        case JobEvent.MEMBER_LEFT:
          // Scaffold — no-op for now
          break;

        default:
          logger.warn({ event: "worker.unknown_job", job_name: job.name }, "Unknown job type");
      }
    },
    {
      connection: redis,
      concurrency: 10,
    },
  );

  worker.on("failed", (job, err) => {
    logger.error(
      { event: "worker.job_failed", job_name: job?.name, error: err.message },
      "Job failed",
    );
  });

  worker.on("error", (err) => {
    logger.error({ event: "worker.error", error: err.message }, "Worker error");
  });

  return worker;
}
