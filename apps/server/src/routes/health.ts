/**
 * GET /health
 *
 * Returns status of all critical dependencies.
 * Used by Docker health checks, load balancers, and monitoring.
 *
 * - "ok": all checks pass → HTTP 200
 * - "degraded": some non-critical checks failing → HTTP 200
 * - "error": critical failure → HTTP 503
 */

import type { FastifyPluginAsync } from "fastify";
import { prisma } from "../lib/prisma.js";
import { env } from "../lib/env.js";

const VERSION = process.env["npm_package_version"] ?? "0.1.0";

const healthRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get("/health", async (request, reply) => {
    const checks: Record<string, "ok" | "error"> = {};
    let overallStatus: "ok" | "degraded" | "error" = "ok";

    // Database check
    try {
      await prisma.$queryRaw`SELECT 1`;
      checks["database"] = "ok";
    } catch {
      checks["database"] = "error";
      overallStatus = "error";
    }

    // Redis check
    try {
      await fastify.redis.ping();
      checks["redis"] = "ok";
    } catch {
      checks["redis"] = "error";
      overallStatus = overallStatus === "error" ? "error" : "degraded";
    }

    // Storage: not implemented in Phase 1 (file uploads are Phase 5)
    checks["storage"] = "ok";

    const httpStatus = overallStatus === "error" ? 503 : 200;

    void reply.status(httpStatus).send({
      status: overallStatus,
      version: VERSION,
      checks,
      uptime_seconds: Math.floor(process.uptime()),
    });
  });
};

export default healthRoute;
