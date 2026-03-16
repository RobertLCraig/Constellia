/**
 * WebSocket client — scaffold.
 * Fully implemented during Task 1.8 (real-time messaging).
 *
 * Will handle:
 * - Connection lifecycle (connect, disconnect, reconnect with backoff)
 * - Typed event emission and subscription
 * - Presence updates
 * - Typing indicator events
 * - Message delivery events
 */

import type { WsMessage } from "@constellia/shared";

export type WsEventHandler<T = unknown> = (payload: T) => void;

export interface ConstelliaWebSocket {
  connect: (url: string, accessToken: string) => void;
  disconnect: () => void;
  send: (message: WsMessage) => void;
  on: <T>(event: string, handler: WsEventHandler<T>) => () => void;
  off: (event: string, handler: WsEventHandler) => void;
  isConnected: () => boolean;
}

// TODO: Implement in Task 1.8
export function createWebSocketClient(): ConstelliaWebSocket {
  throw new Error("WebSocket client not yet implemented. See Task 1.8.");
}
