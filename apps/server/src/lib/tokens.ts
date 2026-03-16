/**
 * JWT access token and opaque refresh token utilities.
 *
 * Access token: 15-minute JWT signed with JWT_SECRET.
 * Refresh token: opaque UUID stored in sessions table as SHA-256 hash.
 */

import { SignJWT, jwtVerify } from "jose";
import { createHash, randomBytes } from "node:crypto";
import { env } from "./env.js";

const secret = new TextEncoder().encode(env.JWT_SECRET);

export interface AccessTokenPayload {
  sub: string; // user ID
  jti: string; // JWT ID (for future revocation)
}

export async function signAccessToken(userId: string): Promise<string> {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${env.JWT_ACCESS_TTL_MINUTES}m`)
    .setJti(randomBytes(16).toString("hex"))
    .sign(secret);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, secret);
  if (!payload.sub) throw new Error("Invalid token: missing sub");
  return { sub: payload.sub, jti: payload.jti as string };
}

export function generateRefreshToken(): string {
  return randomBytes(48).toString("hex");
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
