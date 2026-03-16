/**
 * Auth state — stored in localStorage, restored on page load.
 */

import { setAccessToken } from "../lib/api";
import { connectWs, disconnectWs } from "../lib/ws";

export interface AuthUser {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  email_verified?: boolean;
  locale: string;
  timezone: string;
}

export interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
}

const STORAGE_KEY = "constellia_auth";

export function loadAuthState(): AuthState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AuthState;
  } catch { /* ignore corrupt storage */ }
  return { user: null, accessToken: null, refreshToken: null };
}

export function saveAuthState(state: AuthState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  setAccessToken(state.accessToken);
}

export function clearAuthState(): void {
  localStorage.removeItem(STORAGE_KEY);
  setAccessToken(null);
  disconnectWs();
}

export function applyAuthState(state: AuthState): void {
  saveAuthState(state);
  if (state.accessToken) {
    connectWs(state.accessToken);
  }
}
