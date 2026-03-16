/**
 * Typing indicator — debounced send, auto-stop after 3s silence.
 */

import { useState, useRef, useCallback, useEffect } from "react";
import { wsClient } from "../lib/ws";
import { ServerEvent } from "@constellia/shared";
import { sendTypingStart, sendTypingStop } from "@constellia/api-client";

const STOP_DELAY_MS = 3000;

export function useTyping(channelId: string | null) {
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTyping = useRef(false);

  const onInput = useCallback(() => {
    if (!channelId) return;

    if (!isTyping.current) {
      isTyping.current = true;
      sendTypingStart(wsClient, channelId);
    }

    if (stopTimer.current) clearTimeout(stopTimer.current);
    stopTimer.current = setTimeout(() => {
      isTyping.current = false;
      if (channelId) sendTypingStop(wsClient, channelId);
    }, STOP_DELAY_MS);
  }, [channelId]);

  const onBlur = useCallback(() => {
    if (!channelId || !isTyping.current) return;
    isTyping.current = false;
    if (stopTimer.current) clearTimeout(stopTimer.current);
    sendTypingStop(wsClient, channelId);
  }, [channelId]);

  useEffect(() => {
    const handleStart = (payload: unknown) => {
      const { user_id, channel_id } = payload as { user_id: string; channel_id: string };
      if (channel_id !== channelId) return;
      setTypingUsers((prev) => (prev.includes(user_id) ? prev : [...prev, user_id]));
    };

    const handleStop = (payload: unknown) => {
      const { user_id, channel_id } = payload as { user_id: string; channel_id: string };
      if (channel_id !== channelId) return;
      setTypingUsers((prev) => prev.filter((id) => id !== user_id));
    };

    const unsubStart = wsClient.on(ServerEvent.TYPING_STARTED, handleStart);
    const unsubStop = wsClient.on(ServerEvent.TYPING_STOPPED, handleStop);

    return () => {
      unsubStart();
      unsubStop();
      setTypingUsers([]);
    };
  }, [channelId]);

  return { typingUsers, onInput, onBlur };
}
