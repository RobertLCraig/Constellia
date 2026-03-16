/**
 * Hook to subscribe to a WebSocket event.
 * Automatically unsubscribes on unmount.
 */

import { useEffect } from "react";
import { wsClient } from "../lib/ws";

export function useWsEvent<T = unknown>(event: string, handler: (payload: T) => void): void {
  useEffect(() => {
    const unsub = wsClient.on<T>(event, handler);
    return unsub;
  }, [event, handler]); // eslint-disable-line react-hooks/exhaustive-deps
}
