/**
 * External / central auth server middleware — Phase 3B (scaffold).
 *
 * When EXTERNAL_AUTH_URL is set, this middleware validates incoming JWTs
 * against the external OIDC issuer's JWKS endpoint instead of our local
 * JWT_SECRET. This allows multiple Constellia instances to share a single
 * identity provider.
 *
 * Central auth server architecture:
 *   - A separate Constellia auth-server instance (apps/auth-server/) acts as
 *     the OIDC issuer: it manages users, issues JWTs, and handles OAuth.
 *   - Tenant Constellia instances set EXTERNAL_AUTH_URL to the auth-server URL
 *     and delegate all login/register flows to it.
 *   - Tokens issued by the auth-server carry a `sub` (user UUID) that maps to
 *     a local `User` row (created on first seen via ExternalUser upsert).
 *
 * Status: scaffold — validation logic present, tenant user provisioning is a
 *         stub that will be completed in Phase 3B.
 */

import type { FastifyRequest, FastifyReply } from "fastify";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../lib/env.js";
import { logger } from "../lib/logger.js";

let _jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks(): ReturnType<typeof createRemoteJWKSet> | null {
  if (!env.EXTERNAL_AUTH_URL) return null;
  if (!_jwks) {
    _jwks = createRemoteJWKSet(new URL(`${env.EXTERNAL_AUTH_URL}/.well-known/jwks.json`));
  }
  return _jwks;
}

/**
 * Attempt to verify a JWT against the external auth server.
 * Returns the user sub (UUID) on success, null otherwise.
 *
 * Used inside auth.ts plugin to try external validation before falling back
 * to local JWT_SECRET.
 */
export async function verifyExternalToken(token: string): Promise<string | null> {
  const jwks = getJwks();
  if (!jwks) return null;

  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: env.EXTERNAL_AUTH_URL,
      audience: env.EXTERNAL_AUTH_AUDIENCE,
    });

    if (!payload.sub) return null;

    // Phase 3B TODO: provision local User row if first seen from external issuer
    // For now, we assume the external sub maps to a local user with the same UUID
    return payload.sub;
  } catch (e) {
    logger.debug(
      { event: "external_auth.verify_failed", error: String(e) },
      "External token verification failed",
    );
    return null;
  }
}

export const isExternalAuthEnabled = (): boolean => !!env.EXTERNAL_AUTH_URL;
