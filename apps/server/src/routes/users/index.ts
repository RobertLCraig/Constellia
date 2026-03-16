/**
 * User search — for finding users to start DMs with.
 * GET /api/v1/users/search?q=<query>
 *
 * Authenticated. Returns users matching username or display_name prefix.
 * Excludes the calling user. Max 20 results.
 */

import type { FastifyPluginAsync } from "fastify";
import { prisma } from "../../lib/prisma.js";

const userRoutes: FastifyPluginAsync = async (fastify) => {
  const preHandler = [fastify.authenticate];

  fastify.get("/search", { preHandler }, async (request, reply) => {
    const userId = request.userId;
    const { q } = request.query as { q?: string };

    if (!q || q.trim().length < 2) {
      return reply.code(400).send({
        success: false, data: null,
        error: { code: "INVALID_QUERY", message: "Search query must be at least 2 characters" },
        meta: null,
      });
    }

    const term = q.trim();

    const users = await prisma.user.findMany({
      where: {
        id: { not: userId },
        deleted_at: null,
        OR: [
          { username: { contains: term, mode: "insensitive" } },
          { display_name: { contains: term, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        username: true,
        display_name: true,
        avatar_url: true,
      },
      take: 20,
      orderBy: { username: "asc" },
    });

    return reply.send({ success: true, data: { users }, error: null, meta: null });
  });
};

export default userRoutes;
