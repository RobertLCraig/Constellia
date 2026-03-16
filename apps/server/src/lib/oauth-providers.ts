/**
 * OAuth 2.0 / OIDC provider utilities.
 *
 * Supports: Google, Microsoft, Apple, LinkedIn
 *
 * All providers use PKCE (S256) for the authorization code flow.
 * Apple uses a short-lived JWT as its client_secret (ES256, signed with
 * the private key from APPLE_PRIVATE_KEY env var).
 */

import { randomBytes, createHash } from "node:crypto";
import { SignJWT, importPKCS8, createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "./env.js";

// ── PKCE helpers ──────────────────────────────────────────────────────────────

export function generatePkce(): { verifier: string; challenge: string } {
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

// ── Provider config ───────────────────────────────────────────────────────────

export type OAuthProviderName = "google" | "microsoft" | "apple" | "linkedin";

interface ProviderConfig {
  authUrl: string;
  tokenUrl: string;
  /** null = decode user info from id_token (Apple) */
  userInfoUrl: string | null;
  scopes: string[];
  clientId?: string;
  clientSecret?: string;
  /** Extra params for the auth URL (e.g. response_mode for Apple) */
  extraAuthParams?: Record<string, string>;
}

function getProviderConfig(provider: OAuthProviderName): ProviderConfig | null {
  switch (provider) {
    case "google":
      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return null;
      return {
        authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        tokenUrl: "https://oauth2.googleapis.com/token",
        userInfoUrl: "https://www.googleapis.com/oauth2/v3/userinfo",
        scopes: ["openid", "email", "profile"],
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      };

    case "microsoft":
      if (!env.MICROSOFT_CLIENT_ID || !env.MICROSOFT_CLIENT_SECRET) return null;
      return {
        authUrl: `https://login.microsoftonline.com/${env.MICROSOFT_TENANT_ID}/oauth2/v2.0/authorize`,
        tokenUrl: `https://login.microsoftonline.com/${env.MICROSOFT_TENANT_ID}/oauth2/v2.0/token`,
        userInfoUrl: "https://graph.microsoft.com/v1.0/me",
        scopes: ["openid", "email", "profile", "User.Read"],
        clientId: env.MICROSOFT_CLIENT_ID,
        clientSecret: env.MICROSOFT_CLIENT_SECRET,
      };

    case "apple":
      if (!env.APPLE_CLIENT_ID || !env.APPLE_TEAM_ID || !env.APPLE_KEY_ID || !env.APPLE_PRIVATE_KEY)
        return null;
      return {
        authUrl: "https://appleid.apple.com/auth/authorize",
        tokenUrl: "https://appleid.apple.com/auth/token",
        userInfoUrl: null, // User info comes from id_token
        scopes: ["openid", "name", "email"],
        clientId: env.APPLE_CLIENT_ID,
        // clientSecret generated dynamically — see generateAppleClientSecret()
        extraAuthParams: { response_mode: "form_post" },
      };

    case "linkedin":
      if (!env.LINKEDIN_CLIENT_ID || !env.LINKEDIN_CLIENT_SECRET) return null;
      return {
        authUrl: "https://www.linkedin.com/oauth/v2/authorization",
        tokenUrl: "https://www.linkedin.com/oauth/v2/accessToken",
        userInfoUrl: "https://api.linkedin.com/v2/userinfo",
        scopes: ["openid", "email", "profile"],
        clientId: env.LINKEDIN_CLIENT_ID,
        clientSecret: env.LINKEDIN_CLIENT_SECRET,
      };

    default:
      return null;
  }
}

export function isProviderEnabled(provider: OAuthProviderName): boolean {
  return getProviderConfig(provider) !== null;
}

export function enabledProviders(): OAuthProviderName[] {
  const all: OAuthProviderName[] = ["google", "microsoft", "apple", "linkedin"];
  return all.filter(isProviderEnabled);
}

// ── Apple client_secret (JWT, ES256) ─────────────────────────────────────────

async function generateAppleClientSecret(): Promise<string> {
  const pem = env.APPLE_PRIVATE_KEY!.replace(/\\n/g, "\n");
  const privateKey = await importPKCS8(pem, "ES256");
  return new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: env.APPLE_KEY_ID! })
    .setIssuedAt()
    .setIssuer(env.APPLE_TEAM_ID!)
    .setAudience("https://appleid.apple.com")
    .setSubject(env.APPLE_CLIENT_ID!)
    .setExpirationTime("5m")
    .sign(privateKey);
}

// ── Build authorization URL ───────────────────────────────────────────────────

export function buildAuthUrl(
  provider: OAuthProviderName,
  redirectUri: string,
  state: string,
  challenge: string,
): string {
  const config = getProviderConfig(provider);
  if (!config) throw new Error(`Provider '${provider}' is not configured`);

  const params = new URLSearchParams({
    client_id: config.clientId!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: config.scopes.join(" "),
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    ...config.extraAuthParams,
  });

  return `${config.authUrl}?${params.toString()}`;
}

// ── Exchange authorization code for tokens ────────────────────────────────────

export interface TokenResponse {
  access_token: string;
  id_token?: string;
  refresh_token?: string;
}

export async function exchangeCode(
  provider: OAuthProviderName,
  code: string,
  redirectUri: string,
  verifier: string,
): Promise<TokenResponse> {
  const config = getProviderConfig(provider);
  if (!config) throw new Error(`Provider '${provider}' is not configured`);

  const clientSecret =
    provider === "apple" ? await generateAppleClientSecret() : config.clientSecret!;

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: config.clientId!,
    client_secret: clientSecret,
    code,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  });

  const res = await fetch(config.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token exchange failed [${provider}]: ${res.status} ${text}`);
  }

  return res.json() as Promise<TokenResponse>;
}

// ── Fetch user info ───────────────────────────────────────────────────────────

export interface OAuthUserInfo {
  provider_user_id: string;
  email: string | null;
  name: string | null;
}

export async function fetchUserInfo(
  provider: OAuthProviderName,
  tokens: TokenResponse,
): Promise<OAuthUserInfo> {
  const config = getProviderConfig(provider);
  if (!config) throw new Error(`Provider '${provider}' is not configured`);

  // Apple: decode user info from id_token (no userinfo endpoint)
  if (provider === "apple" && tokens.id_token) {
    const jwks = createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys"));
    const { payload } = await jwtVerify(tokens.id_token, jwks, {
      issuer: "https://appleid.apple.com",
      audience: env.APPLE_CLIENT_ID!,
    });
    return {
      provider_user_id: payload.sub!,
      email: (payload["email"] as string | undefined) ?? null,
      name: null, // Apple only provides name on first authorization
    };
  }

  const res = await fetch(config.userInfoUrl!, {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });

  if (!res.ok) {
    throw new Error(`User info fetch failed [${provider}]: ${res.status}`);
  }

  const data = (await res.json()) as Record<string, unknown>;

  // Normalize across providers
  switch (provider) {
    case "google":
      return {
        provider_user_id: data["sub"] as string,
        email: (data["email"] as string | undefined) ?? null,
        name: (data["name"] as string | undefined) ?? null,
      };
    case "microsoft":
      return {
        provider_user_id: data["id"] as string,
        email: (data["mail"] as string | undefined) ?? (data["userPrincipalName"] as string | undefined) ?? null,
        name: (data["displayName"] as string | undefined) ?? null,
      };
    case "linkedin":
      return {
        provider_user_id: data["sub"] as string,
        email: (data["email"] as string | undefined) ?? null,
        name: (data["name"] as string | undefined) ?? null,
      };
    default:
      throw new Error(`fetchUserInfo: unknown provider ${provider}`);
  }
}
