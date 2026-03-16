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

    // Storage check (local driver: check upload dir is writable; S3: skip in basic check)
    checks["storage"] = "ok"; // TODO: implement storage driver health check in Task 1.12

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
