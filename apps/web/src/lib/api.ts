/**
 * Singleton API client and token management for the web app.
 */

import { ApiClient } from "@constellia/api-client";

const BASE_URL = import.meta.env["VITE_API_URL"] as string | undefined ?? "";

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export const api = new ApiClient({
  baseUrl: BASE_URL,
  platform: "web",
  clientVersion: "1.0.0",
  getAccessToken: () => accessToken,
});

// Typed response envelope
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error: { code: string; message: string } | null;
  meta: { pagination?: { has_more: boolean; oldest_id: string | null } } | null;
}
