/**
 * Push notification worker.
 *
 * Processes PUSH_SEND jobs — sends notifications via Expo's push API.
 * Expo handles routing to FCM (Android) and APNs (iOS) transparently.
 *
 * Job payload: { user_id, title, body, data? }
 */

import { Worker, type Job } from "bullmq";
import { redis } from "../lib/redis.js";
import { logger } from "../lib/logger.js";
import { QUEUE_PUSH, JobEvent } from "@constellia/shared";
import { prisma } from "../lib/prisma.js";

interface PushSendPayload {
  user_id: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

async function sendExpoPush(
  tokens: string[],
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<void> {
  if (tokens.length === 0) return;

  const messages = tokens.map((to) => ({
    to,
    title,
    body,
    data: data ?? {},
    sound: "default" as const,
  }));

  // Expo accepts up to 100 messages per request
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    const response = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(chunk),
    });

    if (!response.ok) {
      logger.warn(
        { event: "push.expo_error", status: response.status },
        "Expo push API returned non-OK status",
      );
    }
  }
}

export function startPushWorker(): Worker {
  const worker = new Worker(
    QUEUE_PUSH,
    async (job: Job) => {
      if (job.name !== JobEvent.PUSH_SEND) return;

      const { user_id, title, body, data } = job.data as PushSendPayload;

      // Fetch all Expo push tokens for this user
      const tokens = await prisma.pushToken.findMany({
        where: { user_id, platform: "expo" },
        select: { token: true },
      });

      const tokenValues = tokens.map((t) => t.token);

      await sendExpoPush(tokenValues, title, body, data);

      logger.info(
        { event: "push.sent", user_id, token_count: tokenValues.length },
        "Push notification sent",
      );
    },
    {
      connection: redis,
      concurrency: 20,
    },
  );

  worker.on("failed", (job, error) => {
    logger.error(
      { event: "push.worker.job_failed", job_name: job?.name, error: error.message },
      "Push job failed",
    );
  });

  worker.on("error", (error) => {
    logger.error({ event: "push.worker.error", error: error.message }, "Push worker error");
  });

  return worker;
}
