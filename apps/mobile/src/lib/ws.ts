/**
 * WebSocket client singleton for mobile.
 * Uses the shared @constellia/api-client WebSocket implementation.
 */

import { createWebSocketClient, type ConstelliaWebSocket } from "@constellia/api-client";
import { getServerUrl, getAccessToken } from "./api";

let _ws: ConstelliaWebSocket | null = null;

export function getWsClient(): ConstelliaWebSocket {
  if (!_ws) _ws = createWebSocketClient();
  return _ws;
}

export function connectWs(): void {
  const url = getServerUrl().replace(/^http/, "ws") + "/ws";
  const token = getAccessToken();
  if (!token) return;
  getWsClient().connect(url, token);
}

export function disconnectWs(): void {
  _ws?.disconnect();
}
