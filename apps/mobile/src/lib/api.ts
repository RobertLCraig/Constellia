/**
 * API client singleton for the mobile app.
 * Server URL stored in expo-secure-store.
 */

import * as SecureStore from "expo-secure-store";
import { ApiClient } from "@constellia/api-client";

const SERVER_URL_KEY = "constellia_server_url";
const TOKEN_KEY = "constellia_access_token";

let _serverUrl = "";
let _accessToken: string | null = null;

export async function initApiClient(): Promise<void> {
  _serverUrl = (await SecureStore.getItemAsync(SERVER_URL_KEY)) ?? "";
  _accessToken = await SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setServerUrl(url: string): Promise<void> {
  _serverUrl = url;
  await SecureStore.setItemAsync(SERVER_URL_KEY, url);
}

export async function setAccessToken(token: string | null): Promise<void> {
  _accessToken = token;
  if (token) {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}

export function getServerUrl(): string { return _serverUrl; }
export function getAccessToken(): string | null { return _accessToken; }

export function createApiClient(): ApiClient {
  return new ApiClient({
    baseUrl: _serverUrl,
    platform: "mobile-ios", // Updated at runtime
    clientVersion: "1.0.0",
    getAccessToken: () => _accessToken,
  });
}

let _client: ApiClient | null = null;

export function api(): ApiClient {
  if (!_client) _client = createApiClient();
  return _client;
}

export function resetApiClient(): void {
  _client = null;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error: { code: string; message: string } | null;
  meta: unknown;
}
