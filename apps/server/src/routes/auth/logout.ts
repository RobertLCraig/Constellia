/**
 * POST /api/v1/auth/logout
 * Revokes the current session (requires authenticated access token).
 * The client must send the refresh token in the body to identify which session to revoke.
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { hashRefreshToken } from "../../lib/tokens.js";
import { ok } from "../../lib/response.js";

const bodySchema = z.object({
  refresh_token: z.string().min(1),
});

const logoutRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post(
    "/logout",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const parse = bodySchema.safeParse(request.body);
      if (parse.success) {
        await prisma.session.deleteMany({
          where: {
            user_id: request.userId,
            token_hash: hashRefreshToken(parse.data.refresh_token),
          },
        });
      }
      request.log.info({ event: "auth.logout" });
      ok(reply, { message: "Logged out." });
    },
  );
};

export default logoutRoute;
