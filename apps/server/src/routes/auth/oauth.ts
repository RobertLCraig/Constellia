/**
 * OAuth 2.0 routes — Phase 3.
 *
 * GET  /auth/oauth/providers              — list enabled providers
 * GET  /auth/oauth/:provider              — initiate flow → { auth_url }
 * GET  /auth/oauth/:provider/callback     — exchange code, create/link user
 * POST /auth/oauth/exchange               — swap one-time code for tokens
 *
 * Flow:
 * 1. Client calls GET /auth/oauth/:provider?redirect_uri=... → gets auth_url
 * 2. Client redirects user to auth_url (provider login)
 * 3. Provider redirects to this server's callback URL
 * 4. Server creates user+session, stores result in Redis (5min TTL)
 * 5. Server redirects browser to {APP_URL}?oauth_code=<one_time_code>
 * 6. Client calls POST /auth/oauth/exchange with { code } → gets tokens
 */

import { randomBytes } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import {
  generatePkce,
  buildAuthUrl,
  exchangeCode,
  fetchUserInfo,
  enabledProviders,
  isProviderEnabled,
  type OAuthProviderName,
} from "../../lib/oauth-providers.js";
import { signAccessToken, generateRefreshToken, hashRefreshToken } from "../../lib/tokens.js";
import { ok, err } from "../../lib/response.js";
import { env } from "../../lib/env.js";
import { addDays } from "../../lib/date.js";
import { hashIp } from "../../lib/logger.js";
import { MemberRole } from "@constellia/shared";

const PROVIDER_STATE_TTL = 600; // 10 minutes — time to complete provider login
const EXCHANGE_CODE_TTL = 300;  // 5 minutes — time to exchange the one-time code

function callbackUrl(provider: string): string {
  return `${env.APP_URL}/api/v1/auth/oauth/${provider}/callback`;
}

const oauthRoutes: FastifyPluginAsync = async (fastify) => {
  // ── List enabled providers ──
  fastify.get("/providers", async (_request, reply) => {
    ok(reply, { providers: enabledProviders() });
  });

  // ── Initiate OAuth flow ──
  fastify.get("/:provider", async (request, reply) => {
    const { provider } = request.params as { provider: string };

    if (!isProviderEnabled(provider as OAuthProviderName)) {
      err(reply, "OAUTH_PROVIDER_UNAVAILABLE", `OAuth provider '${provider}' is not enabled.`, 404);
      return;
    }

    const state = randomBytes(24).toString("base64url");
    const { verifier, challenge } = generatePkce();

    // Store state + PKCE verifier in Redis (keyed by state)
    await fastify.redis.set(
      `oauth:state:${state}`,
      JSON.stringify({ verifier }),
      "EX",
      PROVIDER_STATE_TTL,
    );

    const authUrl = buildAuthUrl(
      provider as OAuthProviderName,
      callbackUrl(provider),
      state,
      challenge,
    );

    ok(reply, { auth_url: authUrl, state });
  });

  // ── OAuth callback (provider redirects here) ──
  fastify.get("/:provider/callback", async (request, reply) => {
    const { provider } = request.params as { provider: string };
    const query = request.query as { code?: string; state?: string; error?: string };

    if (query.error) {
      return reply.redirect(`${env.APP_URL}?oauth_error=${encodeURIComponent(query.error)}`);
    }

    if (!query.code || !query.state) {
      return reply.redirect(`${env.APP_URL}?oauth_error=missing_params`);
    }

    // Validate state + retrieve PKCE verifier
    const stateKey = `oauth:state:${query.state}`;
    const stateRaw = await fastify.redis.get(stateKey);

    if (!stateRaw) {
      return reply.redirect(`${env.APP_URL}?oauth_error=invalid_state`);
    }

    await fastify.redis.del(stateKey);
    const { verifier } = JSON.parse(stateRaw) as { verifier: string };

    try {
      // Exchange code for tokens
      const tokens = await exchangeCode(
        provider as OAuthProviderName,
        query.code,
        callbackUrl(provider),
        verifier,
      );

      // Get user info from provider
      const userInfo = await fetchUserInfo(provider as OAuthProviderName, tokens);

      if (!userInfo.provider_user_id) {
        return reply.redirect(`${env.APP_URL}?oauth_error=no_user_id`);
      }

      // Find or create user
      const user = await findOrCreateOAuthUser(
        provider,
        userInfo.provider_user_id,
        userInfo.email,
        userInfo.name,
        request.ip,
        request.headers["user-agent"] ?? null,
      );

      if (!user) {
        return reply.redirect(`${env.APP_URL}?oauth_error=email_required`);
      }

      // Store auth result as one-time code in Redis
      const oneTimeCode = randomBytes(24).toString("base64url");
      await fastify.redis.set(
        `oauth:exchange:${oneTimeCode}`,
        JSON.stringify({
          user: {
            id: user.id,
            username: user.username,
            display_name: user.display_name,
            avatar_url: user.avatar_url,
            locale: user.locale,
            timezone: user.timezone,
            email_verified: user.email_verified,
          },
          access_token: user.access_token,
          refresh_token: user.refresh_token,
          expires_at: user.expires_at,
        }),
        "EX",
        EXCHANGE_CODE_TTL,
      );

      return reply.redirect(`${env.APP_URL}?oauth_code=${oneTimeCode}`);
    } catch (e) {
      request.log.error({ event: "oauth.callback.error", provider, error: String(e) });
      return reply.redirect(`${env.APP_URL}?oauth_error=server_error`);
    }
  });

  // ── Exchange one-time code for tokens (called by the frontend) ──
  fastify.post("/exchange", async (request, reply) => {
    const parse = z.object({ code: z.string().min(1) }).safeParse(request.body);
    if (!parse.success) {
      err(reply, "VALIDATION_ERROR", "code is required", 422);
      return;
    }

    const key = `oauth:exchange:${parse.data.code}`;
    const raw = await fastify.redis.get(key);

    if (!raw) {
      err(reply, "OAUTH_CODE_INVALID", "Invalid or expired OAuth code.", 400);
      return;
    }

    await fastify.redis.del(key);

    const result = JSON.parse(raw) as {
      user: object;
      access_token: string;
      refresh_token: string;
      expires_at: string;
    };

    ok(reply, result);
  });
};

// ── Find or create user from OAuth account ────────────────────────────────────

interface OAuthUserResult {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  locale: string;
  timezone: string;
  email_verified: boolean;
  access_token: string;
  refresh_token: string;
  expires_at: string;
}

async function findOrCreateOAuthUser(
  provider: string,
  providerUserId: string,
  email: string | null,
  name: string | null,
  ip: string,
  userAgent: string | null,
): Promise<OAuthUserResult | null> {
  // 1. Check if we already have this OAuth account linked
  const existingOAuth = await prisma.oAuthAccount.findUnique({
    where: { provider_provider_user_id: { provider, provider_user_id: providerUserId } },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          display_name: true,
          avatar_url: true,
          locale: true,
          timezone: true,
          email_verified: true,
          deleted_at: true,
        },
      },
    },
  });

  if (existingOAuth && !existingOAuth.user.deleted_at) {
    return createSession(existingOAuth.user, ip, userAgent);
  }

  // 2. If we have an email, try to link to an existing user account
  if (email) {
    const existingUser = await prisma.user.findFirst({
      where: { email: email.toLowerCase(), deleted_at: null },
      select: {
        id: true,
        username: true,
        display_name: true,
        avatar_url: true,
        locale: true,
        timezone: true,
        email_verified: true,
      },
    });

    if (existingUser) {
      // Link this OAuth provider to the existing account
      await prisma.oAuthAccount.create({
        data: { user_id: existingUser.id, provider, provider_user_id: providerUserId },
      });
      return createSession(existingUser, ip, userAgent);
    }
  } else {
    // Provider didn't give us an email — cannot create a new account
    return null;
  }

  // 3. Create a new user account
  const username = await uniqueUsername(
    name?.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 28) || provider,
  );

  const user = await prisma.user.create({
    data: {
      email: email.toLowerCase(),
      username,
      display_name: name ?? username,
      password_hash: "", // OAuth users have no password — disallow password login
      email_verified: true, // Provider has verified the email
      consent_given_at: new Date(),
      preferences: { create: {} },
      oauth_accounts: {
        create: { provider, provider_user_id: providerUserId },
      },
    },
    select: {
      id: true,
      username: true,
      display_name: true,
      avatar_url: true,
      locale: true,
      timezone: true,
      email_verified: true,
    },
  });

  return createSession(user, ip, userAgent);
}

async function createSession(
  user: {
    id: string;
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    locale: string;
    timezone: string;
    email_verified: boolean;
  },
  ip: string,
  userAgent: string | null,
): Promise<OAuthUserResult> {
  const refreshToken = generateRefreshToken();
  const expiresAt = addDays(new Date(), env.SESSION_TTL_DAYS);

  await prisma.session.create({
    data: {
      user_id: user.id,
      token_hash: hashRefreshToken(refreshToken),
      ip_address_hash: hashIp(ip),
      user_agent: userAgent,
      expires_at: expiresAt,
    },
  });

  const accessToken = await signAccessToken(user.id);

  return {
    ...user,
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_at: expiresAt.toISOString(),
  };
}

async function uniqueUsername(base: string): Promise<string> {
  const sanitised = base.replace(/[^a-z0-9_-]/g, "").slice(0, 28) || "user";
  let candidate = sanitised;
  let attempt = 0;

  while (attempt < 10) {
    const existing = await prisma.user.findFirst({
      where: { username: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
    candidate = `${sanitised}${randomBytes(3).toString("hex")}`;
    attempt++;
  }

  return `${sanitised}${Date.now()}`;
}

export default oauthRoutes;
