/**
 * Singleton WebSocket client for the web app.
 */

import { createWebSocketClient } from "@constellia/api-client";

export const wsClient = createWebSocketClient();

const WS_URL =
  (import.meta.env["VITE_WS_URL"] as string | undefined) ??
  `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/ws`;

export function connectWs(accessToken: string): void {
  wsClient.connect(WS_URL, accessToken);
}

export function disconnectWs(): void {
  wsClient.disconnect();
}
