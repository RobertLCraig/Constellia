import type { FastifyInstance } from "fastify";
import { getJwks } from "../lib/jwt.js";

/**
 * GET /.well-known/jwks.json
 * Published so that Constellia server instances can verify JWTs issued here
 * without calling back to the auth server on every request.
 */
export default async function jwksRoute(fastify: FastifyInstance): Promise<void> {
  fastify.get("/.well-known/jwks.json", async (_request, reply) => {
    const jwks = await getJwks();
    return reply
      .header("Cache-Control", "public, max-age=3600")
      .send(jwks);
  });

  // Also expose OIDC discovery document so OIDC-aware clients can auto-configure
  fastify.get("/.well-known/openid-configuration", async (_request, reply) => {
    const base = process.env["APP_URL"] ?? "http://localhost:4001";
    return reply.send({
      issuer: process.env["JWT_ISSUER"] ?? base,
      jwks_uri: `${base}/.well-known/jwks.json`,
      token_endpoint: `${base}/api/v1/auth/token`,
      grant_types_supported: ["password", "refresh_token"],
      response_types_supported: ["token"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
    });
  });
}
