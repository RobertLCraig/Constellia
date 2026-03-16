import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import { env } from "./lib/env.js";
import { connectRedis } from "./lib/redis.js";
import jwksRoute from "./routes/jwks.js";
import tokenRoute from "./routes/auth/token.js";

const fastify = Fastify({
  logger: {
    level: process.env["LOG_LEVEL"] ?? "info",
    transport: process.env["NODE_ENV"] === "development"
      ? { target: "pino-pretty", options: { colorize: true } }
      : undefined,
  },
});

await fastify.register(cors, {
  origin: true,
  credentials: true,
});

await fastify.register(cookie);

// JWKS + OIDC discovery (at root, no prefix)
await fastify.register(jwksRoute);

// Auth endpoints
await fastify.register(
  async (router) => {
    await router.register(tokenRoute);
  },
  { prefix: "/api/v1/auth" },
);

fastify.get("/healthz", async () => ({ ok: true }));

await connectRedis();

try {
  await fastify.listen({ port: env.PORT, host: env.HOST });
  fastify.log.info(`Auth server listening on ${env.HOST}:${env.PORT}`);
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}
