/**
 * GET /metrics
 *
 * Prometheus-compatible metrics endpoint.
 * Scaffold in Phase 1 — fully implemented in Phase 2.
 */

import type { FastifyPluginAsync } from "fastify";

const metricsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get("/metrics", async (request, reply) => {
    // Phase 1 scaffold — returns minimal valid Prometheus format
    const uptime = process.uptime();
    const metrics = [
      `# HELP constellia_uptime_seconds Server uptime in seconds`,
      `# TYPE constellia_uptime_seconds gauge`,
      `constellia_uptime_seconds ${uptime.toFixed(2)}`,
      ``,
      `# HELP constellia_info Build information`,
      `# TYPE constellia_info gauge`,
      `constellia_info{version="${process.env["npm_package_version"] ?? "0.1.0"}"} 1`,
    ].join("\n");

    void reply
      .status(200)
      .header("Content-Type", "text/plain; version=0.0.4")
      .send(metrics);
  });
};

export default metricsRoute;
