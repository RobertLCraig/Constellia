/**
 * REST API client — scaffold.
 * Fully implemented during Tasks 1.3–1.15.
 */

import type { ClientPlatform } from "@constellia/shared";
import {
  HEADER_CLIENT_PLATFORM,
  HEADER_CLIENT_VERSION,
  HEADER_MIN_CLIENT_VERSION,
  MIN_CLIENT_VERSION,
} from "@constellia/shared";

export interface ApiClientOptions {
  baseUrl: string;
  platform: ClientPlatform;
  clientVersion: string;
  getAccessToken?: () => string | null;
  onTokenExpired?: () => Promise<string | null>;
  onUpdateRequired?: () => void;
  onUpdateAvailable?: (latestVersion: string) => void;
}

export class ApiClient {
  private readonly options: ApiClientOptions;

  constructor(options: ApiClientOptions) {
    this.options = options;
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      [HEADER_CLIENT_VERSION]: this.options.clientVersion,
      [HEADER_CLIENT_PLATFORM]: this.options.platform,
      ...extra,
    };

    const token = this.options.getAccessToken?.();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    return headers;
  }

  private checkVersionHeaders(response: Response): void {
    const minVersion = response.headers.get(HEADER_MIN_CLIENT_VERSION);
    const latestVersion = response.headers.get("x-latest-client-version");

    if (minVersion && this.compareVersions(this.options.clientVersion, minVersion) < 0) {
      this.options.onUpdateRequired?.();
    } else if (
      latestVersion &&
      this.compareVersions(this.options.clientVersion, latestVersion) < 0
    ) {
      this.options.onUpdateAvailable?.(latestVersion);
    }
  }

  private compareVersions(a: string, b: string): number {
    const aParts = a.split(".").map(Number);
    const bParts = b.split(".").map(Number);
    for (let i = 0; i < 3; i++) {
      const diff = (aParts[i] ?? 0) - (bParts[i] ?? 0);
      if (diff !== 0) return diff;
    }
    return 0;
  }

  async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const url = `${this.options.baseUrl}${path}`;
    const response = await fetch(url, {
      method,
      headers: this.buildHeaders(),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    this.checkVersionHeaders(response);

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: { code: "NETWORK_ERROR" } }));
      throw error;
    }

    return response.json() as Promise<T>;
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>("GET", path);
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("POST", path, body);
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("PUT", path, body);
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("PATCH", path, body);
  }

  delete<T>(path: string): Promise<T> {
    return this.request<T>("DELETE", path);
  }
}

export { MIN_CLIENT_VERSION };
