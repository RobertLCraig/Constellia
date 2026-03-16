/**
 * Session management endpoints.
 *
 * GET  /api/v1/account/sessions        — list active sessions
 * DELETE /api/v1/account/sessions/:id  — revoke a specific session
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { hashRefreshToken } from "../../lib/tokens.js";
import { ok, notFound } from "../../lib/response.js";

const revokeParamsSchema = z.object({ id: z.string().uuid() });

const sessionsRoute: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  // List sessions
  fastify.get("/sessions", { preHandler }, async (request, reply) => {
    const sessions = await prisma.session.findMany({
      where: { user_id: request.userId, expires_at: { gt: new Date() } },
      orderBy: { last_used_at: "desc" },
      select: {
        id: true,
        user_agent: true,
        last_used_at: true,
        created_at: true,
        expires_at: true,
      },
    });

    ok(reply, { sessions });
  });

  // Revoke a session
  fastify.delete("/sessions/:id", { preHandler }, async (request, reply) => {
    const parse = revokeParamsSchema.safeParse(request.params);
    if (!parse.success) {
      notFound(reply);
      return;
    }

    const deleted = await prisma.session.deleteMany({
      where: { id: parse.data.id, user_id: request.userId },
    });

    if (deleted.count === 0) {
      notFound(reply, "Session not found.");
      return;
    }

    ok(reply, { message: "Session revoked." });
  });

  // Revoke all sessions
  fastify.delete("/sessions", { preHandler }, async (request, reply) => {
    await prisma.session.deleteMany({ where: { user_id: request.userId } });
    ok(reply, { message: "All sessions revoked." });
  });
};

export { hashRefreshToken };
export default sessionsRoute;
