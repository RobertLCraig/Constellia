/// <reference types="node" />
/**
 * GET /metrics
 *
 * Prometheus-compatible metrics endpoint.
 * Scaffold in Phase 1 — fully implemented in Phase 2.
 */

import type { FastifyPluginAsync } from "fastify";
import { prisma } from "../lib/prisma.js";

const metricsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get("/metrics", async (request, reply) => {
    const uptime = process.uptime();
    const [userCount, communityCount, messageCount, sessionCount] = await Promise.all([
      prisma.user.count({ where: { deleted_at: null } }),
      prisma.community.count({ where: { deleted_at: null } }),
      prisma.message.count({ where: { deleted_at: null } }),
      prisma.session.count({ where: { expires_at: { gt: new Date() } } }),
    ]);

    const memory = process.memoryUsage();

    const metrics = [
      `# HELP constellia_uptime_seconds Server uptime in seconds`,
      `# TYPE constellia_uptime_seconds gauge`,
      `constellia_uptime_seconds ${uptime.toFixed(2)}`,
      ``,
      `# HELP constellia_users_total Total number of active users`,
      `# TYPE constellia_users_total gauge`,
      `constellia_users_total ${userCount}`,
      ``,
      `# HELP constellia_communities_total Total number of active communities`,
      `# TYPE constellia_communities_total gauge`,
      `constellia_communities_total ${communityCount}`,
      ``,
      `# HELP constellia_messages_total Total number of non-deleted messages`,
      `# TYPE constellia_messages_total gauge`,
      `constellia_messages_total ${messageCount}`,
      ``,
      `# HELP constellia_sessions_active Total number of active sessions`,
      `# TYPE constellia_sessions_active gauge`,
      `constellia_sessions_active ${sessionCount}`,
      ``,
      `# HELP constellia_memory_rss_bytes Resident set size in bytes`,
      `# TYPE constellia_memory_rss_bytes gauge`,
      `constellia_memory_rss_bytes ${memory.rss}`,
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
