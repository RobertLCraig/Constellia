/**
 * RS256 JWT utilities for the central auth server.
 *
 * Access tokens: RS256 signed, 15-minute TTL (configurable).
 * JWKS endpoint publishes the public key so Constellia instances can
 * verify tokens without calling back to the auth server.
 */

import { SignJWT, exportJWK, importPKCS8, importSPKI, type KeyLike } from "jose";
import { env, getPrivateKeyPem, getPublicKeyPem } from "./env.js";

let _privateKey: KeyLike | null = null;
let _publicKey: KeyLike | null = null;
let _jwks: { keys: object[] } | null = null;

async function privateKey(): Promise<KeyLike> {
  if (!_privateKey) {
    _privateKey = await importPKCS8(getPrivateKeyPem(), "RS256");
  }
  return _privateKey;
}

async function publicKey(): Promise<KeyLike> {
  if (!_publicKey) {
    _publicKey = await importSPKI(getPublicKeyPem(), "RS256");
  }
  return _publicKey;
}

export async function signAccessToken(userId: string, extraClaims: Record<string, unknown> = {}): Promise<string> {
  const key = await privateKey();
  return new SignJWT({ sub: userId, ...extraClaims })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${env.JWT_ACCESS_TTL_SECONDS}s`)
    .sign(key);
}

export async function getJwks(): Promise<{ keys: object[] }> {
  if (_jwks) return _jwks;
  const pub = await publicKey();
  const jwk = await exportJWK(pub);
  jwk.use = "sig";
  jwk.alg = "RS256";
  // kid derived from public key material — stable across restarts
  jwk.kid = "auth-server-key-1";
  _jwks = { keys: [jwk] };
  return _jwks;
}
