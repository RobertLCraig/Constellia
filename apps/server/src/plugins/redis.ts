/**
 * Registers Redis as a Fastify decorator so routes can access it via fastify.redis
 */

import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import { redis } from "../lib/redis.js";

const redisPlugin: FastifyPluginAsync = async (fastify) => {
  if (redis.status === "wait") {
    await redis.connect();
  }
  fastify.decorate("redis", redis);
  fastify.addHook("onClose", async () => {
    await redis.quit();
  });
};

export default fp(redisPlugin, { name: "redis" });
