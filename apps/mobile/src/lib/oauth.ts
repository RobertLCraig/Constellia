/**
 * Mobile OAuth helper — deep-link based flow.
 *
 * Flow:
 * 1. Call initiateOAuth(provider, serverUrl) → opens the server's OAuth
 *    authorize URL in the system browser via Linking.openURL().
 * 2. The server's callback redirects to the deep link:
 *    constellia://auth-callback?oauth_code=<one_time_code>
 *    or constellia://auth-callback?oauth_error=<reason>
 * 3. The app's deep-link handler (app/(auth)/oauth-callback.tsx) receives the
 *    URL, extracts the code, and calls POST /api/v1/auth/oauth/exchange.
 *
 * The deep link scheme "constellia" must be registered in app.json:
 *   { "expo": { "scheme": "constellia" } }
 */

import { Linking } from "react-native";
import { api, type ApiResponse } from "./api";
import { type AuthUser } from "./auth";

interface OAuthExchangeResponse {
  user: AuthUser;
  access_token: string;
  refresh_token: string;
  expires_at: string;
}

/**
 * Open the server's OAuth flow in the system browser.
 * The server will redirect back to constellia://auth-callback?oauth_code=...
 */
export async function initiateOAuth(
  provider: string,
  serverUrl: string,
): Promise<void> {
  // We need the server to redirect back to our deep link after OAuth completes
  const redirectUri = "constellia://auth-callback";
  const initiateUrl = `${serverUrl}/api/v1/auth/oauth/${provider}?mobile_redirect=${encodeURIComponent(redirectUri)}`;

  // Get the auth URL from our server (includes PKCE state)
  const res = await api().get<ApiResponse<{ auth_url: string }>>(
    `/api/v1/auth/oauth/${provider}`,
  );
  await Linking.openURL(res.data.auth_url);
}

/**
 * Exchange the one-time code received via deep link for tokens.
 * Called from the oauth-callback screen.
 */
export async function exchangeOAuthCode(
  code: string,
): Promise<OAuthExchangeResponse> {
  const res = await api().post<ApiResponse<OAuthExchangeResponse>>(
    "/api/v1/auth/oauth/exchange",
    { code },
  );
  return res.data;
}

/**
 * Fetch which OAuth providers are enabled on this server.
 */
export async function fetchEnabledProviders(): Promise<string[]> {
  try {
    const res = await api().get<ApiResponse<{ providers: string[] }>>(
      "/api/v1/auth/oauth/providers",
    );
    return res.data.providers;
  } catch {
    return [];
  }
}

// Type stub — the full AuthUser type is in web app; mobile uses a subset
interface AuthUser {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}
