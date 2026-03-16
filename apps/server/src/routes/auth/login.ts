/**
 * POST /api/v1/auth/login
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import * as argon2 from "argon2";
import { prisma } from "../../lib/prisma.js";
import { signAccessToken, generateRefreshToken, hashRefreshToken } from "../../lib/tokens.js";
import { ok, err } from "../../lib/response.js";
import { hashIp } from "../../lib/logger.js";
import { env } from "../../lib/env.js";
import { addDays } from "../../lib/date.js";

const bodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const loginRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post("/login", async (request, reply) => {
    const parse = bodySchema.safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", "Invalid request body", 422);
      return;
    }

    const { email, password } = parse.data;

    const user = await prisma.user.findFirst({
      where: { email: email.toLowerCase(), deleted_at: null },
      select: {
        id: true,
        password_hash: true,
        username: true,
        display_name: true,
        avatar_url: true,
        locale: true,
        timezone: true,
        email_verified: true,
        mfa_enabled: true,
        mfa_preferred_method: true,
      },
    });

    // Use constant-time comparison even when user not found
    // to prevent timing-based email enumeration
    const dummyHash =
      "$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHQ$hash";
    const hashToCheck = user?.password_hash ?? dummyHash;

    let passwordValid = false;
    try {
      passwordValid = await argon2.verify(hashToCheck, password);
    } catch {
      // argon2 throws on malformed hash — treat as invalid
    }

    if (!user || !passwordValid) {
      err(reply, "AUTH_INVALID_CREDENTIALS", "Invalid email or password.", 401);
      return;
    }

    // MFA check — if enabled, return a short-lived challenge token instead of a session
    if (user.mfa_enabled) {
      const { createMfaChallenge } = await import("./mfa.js");
      const mfaToken = await createMfaChallenge(fastify.redis, user.id);

      request.log.info({ event: "auth.login.mfa_required" });

      ok(reply, {
        mfa_required: true,
        mfa_token: mfaToken,
        mfa_method: user.mfa_preferred_method,
      });
      return;
    }

    const refreshToken = generateRefreshToken();
    const expiresAt = addDays(new Date(), env.SESSION_TTL_DAYS);

    await prisma.session.create({
      data: {
        user_id: user.id,
        token_hash: hashRefreshToken(refreshToken),
        ip_address_hash: hashIp(request.ip),
        user_agent: request.headers["user-agent"] ?? null,
        expires_at: expiresAt,
      },
    });

    const accessToken = await signAccessToken(user.id);

    request.log.info({ event: "auth.login" });

    ok(reply, {
      mfa_required: false,
      user: {
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        avatar_url: user.avatar_url,
        locale: user.locale,
        timezone: user.timezone,
        email_verified: user.email_verified,
      },
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_at: expiresAt.toISOString(),
    });
  });
};

export default loginRoute;
