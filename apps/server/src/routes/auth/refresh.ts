/**
 * POST /api/v1/auth/refresh
 * Exchange a valid refresh token for a new access token.
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import {
  signAccessToken,
  hashRefreshToken,
  generateRefreshToken,
} from "../../lib/tokens.js";
import { ok, err } from "../../lib/response.js";
import { env } from "../../lib/env.js";
import { addDays } from "../../lib/date.js";
import { hashIp } from "../../lib/logger.js";

const bodySchema = z.object({
  refresh_token: z.string().min(1),
});

const refreshRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post("/refresh", async (request, reply) => {
    const parse = bodySchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", "Invalid request body", 422);
      return;
    }

    const tokenHash = hashRefreshToken(parse.data.refresh_token);

    const session = await prisma.session.findFirst({
      where: {
        token_hash: tokenHash,
        expires_at: { gt: new Date() },
      },
      include: { user: { select: { id: true, deleted_at: true } } },
    });

    if (!session || session.user.deleted_at) {
      err(reply, "AUTH_TOKEN_EXPIRED", "Session expired or invalid.", 401);
      return;
    }

    // Rotate the refresh token (issue new one, delete old session)
    const newRefreshToken = generateRefreshToken();
    const expiresAt = addDays(new Date(), env.SESSION_TTL_DAYS);

    await prisma.$transaction([
      prisma.session.delete({ where: { id: session.id } }),
      prisma.session.create({
        data: {
          user_id: session.user_id,
          token_hash: hashRefreshToken(newRefreshToken),
          ip_address_hash: hashIp(request.ip),
          user_agent: request.headers["user-agent"] ?? null,
          expires_at: expiresAt,
        },
      }),
    ]);

    const accessToken = await signAccessToken(session.user_id);

    ok(reply, {
      access_token: accessToken,
      refresh_token: newRefreshToken,
      expires_at: expiresAt.toISOString(),
    });
  });
};

export default refreshRoute;
