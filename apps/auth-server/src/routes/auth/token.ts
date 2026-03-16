/**
 * POST /api/v1/auth/token
 *
 * Grants an RS256 access token + opaque refresh token.
 * grant_type=password   — email + password credential exchange
 * grant_type=refresh_token — exchange refresh token for new pair
 *
 * This endpoint is the integration surface for Constellia instances
 * acting as an OAuth client to the central auth server.
 */

import type { FastifyInstance } from "fastify";
import { PrismaClient } from "@prisma/client";
import * as argon2 from "argon2";
import { randomBytes } from "crypto";
import { signAccessToken } from "../../lib/jwt.js";
import { env } from "../../lib/env.js";

const prisma = new PrismaClient();

interface PasswordGrantBody {
  grant_type: "password";
  email: string;
  password: string;
}

interface RefreshGrantBody {
  grant_type: "refresh_token";
  refresh_token: string;
}

type TokenBody = PasswordGrantBody | RefreshGrantBody;

function refreshExpiresAt(): Date {
  const d = new Date();
  d.setDate(d.getDate() + env.JWT_REFRESH_TTL_DAYS);
  return d;
}

export default async function tokenRoute(fastify: FastifyInstance): Promise<void> {
  fastify.post<{ Body: TokenBody }>("/token", async (request, reply) => {
    const body = request.body;

    if (body.grant_type === "password") {
      const user = await prisma.user.findUnique({ where: { email: body.email } });
      if (!user || !user.password_hash) {
        return reply.code(401).send({ error: { message: "Invalid credentials" } });
      }

      const valid = await argon2.verify(user.password_hash, body.password);
      if (!valid) {
        return reply.code(401).send({ error: { message: "Invalid credentials" } });
      }

      const accessToken = await signAccessToken(user.id, {
        username: user.username,
        email: user.email,
      });

      const tokenValue = randomBytes(48).toString("base64url");
      await prisma.refreshToken.create({
        data: {
          user_id: user.id,
          token: tokenValue,
          expires_at: refreshExpiresAt(),
        },
      });

      return reply.send({
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: env.JWT_ACCESS_TTL_SECONDS,
        refresh_token: tokenValue,
      });
    }

    if (body.grant_type === "refresh_token") {
      const stored = await prisma.refreshToken.findUnique({
        where: { token: body.refresh_token },
        include: { user: true },
      });

      if (!stored || stored.expires_at < new Date()) {
        return reply.code(401).send({ error: { message: "Invalid or expired refresh token" } });
      }

      // Rotate refresh token
      await prisma.refreshToken.delete({ where: { id: stored.id } });

      const newToken = randomBytes(48).toString("base64url");
      await prisma.refreshToken.create({
        data: {
          user_id: stored.user_id,
          token: newToken,
          expires_at: refreshExpiresAt(),
        },
      });

      const accessToken = await signAccessToken(stored.user_id, {
        username: stored.user.username,
        email: stored.user.email,
      });

      return reply.send({
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: env.JWT_ACCESS_TTL_SECONDS,
        refresh_token: newToken,
      });
    }

    return reply.code(400).send({ error: { message: "Unsupported grant_type" } });
  });
}
