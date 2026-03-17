/**
 * Authentication middleware.
 *
 * Verifies the Bearer JWT on protected routes.
 * Attaches the authenticated user ID to the request.
 *
 * Usage: add `preHandler: [fastify.authenticate]` to protected route options.
 */

import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from "fastify";
import fp from "fastify-plugin";
import { verifyAccessToken } from "../lib/tokens.js";
import { unauthorized } from "../lib/response.js";

const authPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.decorate(
    "authenticate",
    async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
      const authHeader = request.headers.authorization;
      if (!authHeader?.startsWith("Bearer ")) {
        unauthorized(reply);
        return;
      }

      const token = authHeader.slice(7);
      try {
        const payload = await verifyAccessToken(token);
        request.userId = payload.sub;
      } catch {
        unauthorized(reply, "AUTH_TOKEN_EXPIRED");
        return;
      }
    },
  );
};

export default fp(authPlugin, { name: "auth" });

// Extend Fastify types
declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    userId: string;
  }
}
