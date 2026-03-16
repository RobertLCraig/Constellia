import Redis from "ioredis";
import { env } from "./env.js";
import { logger } from "./logger.js";

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null, // Required by BullMQ
  enableReadyCheck: false,
  lazyConnect: true,
});

redis.on("error", (err: Error) => {
  logger.error({ event: "redis.error", message: err.message }, "Redis error");
});

redis.on("connect", () => {
  logger.info({ event: "redis.connect" }, "Redis connected");
});

/**
 * Separate Redis connection for pub/sub.
 * Redis pub/sub connections can only be used for pub/sub — not general commands.
 */
export const redisSub = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  lazyConnect: true,
});

export const redisPub = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  lazyConnect: true,
});
