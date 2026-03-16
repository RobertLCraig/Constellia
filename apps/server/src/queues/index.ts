/**
 * BullMQ queue definitions.
 *
 * All queues share the same Redis connection.
 * Workers are registered in src/workers/.
 */

import { Queue } from "bullmq";
import { redis } from "../lib/redis.js";
import { QUEUE_MAIN, QUEUE_EMAIL, QUEUE_PUSH, QUEUE_EXPORT } from "@constellia/shared";

const connection = redis;

/** Main event bus — MESSAGE_CREATED, MEMBER_JOINED, etc. */
export const mainQueue = new Queue(QUEUE_MAIN, { connection });

/** Email send jobs — decoupled from request path. */
export const emailQueue = new Queue(QUEUE_EMAIL, { connection });

/** Push notification jobs (scaffold — Phase 2). */
export const pushQueue = new Queue(QUEUE_PUSH, { connection });

/** Data export jobs. */
export const exportQueue = new Queue(QUEUE_EXPORT, { connection });
