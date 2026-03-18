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

  // ── Get public profile by ID ──
  fastify.get("/:userId", { preHandler }, async (request, reply) => {
    const { userId } = request.params as { userId: string };

    const user = await prisma.user.findFirst({
      where: { id: userId, deleted_at: null },
      select: {
        id: true,
        username: true,
        display_name: true,
        avatar_url: true,
        bio: true,
        tagline: true,
        status_text: true,
        status_emoji: true,
        created_at: true,
      },
    });

    if (!user) {
      return reply.code(404).send({
        success: false, data: null,
        error: { code: "NOT_FOUND", message: "User not found" },
        meta: null,
      });
    }

    return reply.send({ success: true, data: { user }, error: null, meta: null });
  });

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
