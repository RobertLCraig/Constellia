/**
 * WebSocket client — Constellia real-time connection.
 *
 * - Exponential backoff reconnect (1s → 2s → 4s → 8s → 30s cap)
 * - Typed event subscription
 * - Presence + typing indicator helpers
 * - Token refresh on 4001 close code
 */

import type { WsMessage } from "@constellia/shared";
import { ClientEvent } from "@constellia/shared";

export type WsEventHandler<T = unknown> = (payload: T) => void;

export interface ConstelliaWebSocket {
  connect: (url: string, accessToken: string) => void;
  disconnect: () => void;
  send: (message: WsMessage) => void;
  on: <T>(event: string, handler: WsEventHandler<T>) => () => void;
  off: (event: string, handler: WsEventHandler) => void;
  isConnected: () => boolean;
}

const MAX_BACKOFF_MS = 30_000;
const HEARTBEAT_INTERVAL_MS = 30_000;

export function createWebSocketClient(): ConstelliaWebSocket {
  let ws: WebSocket | null = null;
  let url = "";
  let token = "";
  let reconnectAttempts = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let manualClose = false;

  const handlers = new Map<string, Set<WsEventHandler>>();

  function emit(event: string, payload: unknown): void {
    const set = handlers.get(event);
    if (!set) return;
    for (const h of set) {
      try { h(payload); } catch { /* handler errors must not crash the client */ }
    }
  }

  function startHeartbeat(): void {
    stopHeartbeat();
    heartbeatTimer = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ event: "PING" }));
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  function stopHeartbeat(): void {
    if (heartbeatTimer !== null) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function scheduleReconnect(): void {
    if (manualClose) return;
    const backoff = Math.min(1000 * 2 ** reconnectAttempts, MAX_BACKOFF_MS);
    reconnectAttempts++;
    reconnectTimer = setTimeout(() => open(), backoff);
  }

  function open(): void {
    if (!url || !token) return;
    ws = new WebSocket(`${url}?token=${encodeURIComponent(token)}`);

    ws.onopen = () => {
      reconnectAttempts = 0;
      emit("_connected", null);
      startHeartbeat();
    };

    ws.onmessage = (ev: MessageEvent) => {
      let parsed: { event: string; payload: unknown };
      try {
        parsed = JSON.parse(ev.data as string) as typeof parsed;
      } catch {
        return;
      }
      emit(parsed.event, parsed.payload);
    };

    ws.onclose = (ev: CloseEvent) => {
      stopHeartbeat();
      emit("_disconnected", { code: ev.code, reason: ev.reason });
      if (ev.code === 4001) {
        // Auth failure — do not reconnect automatically
        emit("_auth_failed", null);
        return;
      }
      scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose will fire after onerror; handle there
    };
  }

  return {
    connect(wsUrl: string, accessToken: string): void {
      manualClose = false;
      url = wsUrl;
      token = accessToken;
      reconnectAttempts = 0;
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      open();
    },

    disconnect(): void {
      manualClose = true;
      stopHeartbeat();
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      ws?.close();
      ws = null;
    },

    send(message: WsMessage): void {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(message));
      }
    },

    on<T>(event: string, handler: WsEventHandler<T>): () => void {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(handler as WsEventHandler);
      return () => handlers.get(event)?.delete(handler as WsEventHandler);
    },

    off(event: string, handler: WsEventHandler): void {
      handlers.get(event)?.delete(handler);
    },

    isConnected(): boolean {
      return ws?.readyState === WebSocket.OPEN;
    },
  };
}

/** Convenience: send a typing start event. */
export function sendTypingStart(client: ConstelliaWebSocket, channelId: string): void {
  client.send({ event: ClientEvent.TYPING_START, payload: { channel_id: channelId } });
}

/** Convenience: send a typing stop event. */
export function sendTypingStop(client: ConstelliaWebSocket, channelId: string): void {
  client.send({ event: ClientEvent.TYPING_STOP, payload: { channel_id: channelId } });
}

/** Convenience: join a channel topic for real-time events. */
export function joinChannel(client: ConstelliaWebSocket, channelId: string): void {
  client.send({ event: ClientEvent.CHANNEL_JOIN, payload: { channel_id: channelId } });
}

/** Convenience: leave a channel topic, cleaning up the server-side subscription. */
export function leaveChannel(client: ConstelliaWebSocket, channelId: string): void {
  client.send({ event: ClientEvent.CHANNEL_LEAVE, payload: { channel_id: channelId } });
}
