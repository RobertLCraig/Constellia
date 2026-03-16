/**
 * Desktop OS notification hook.
 *
 * When running inside the Electron desktop app, sends OS notifications for
 * new messages that arrive while the window is not focused.
 *
 * Falls back to the Web Notifications API when available (browser).
 */

import { useEffect } from "react";
import { getWsClient } from "../lib/ws";
import { ServerEvent } from "@constellia/shared";
import { useApp } from "../context/AppContext";

interface MessageCreatedPayload {
  message: {
    id: string;
    channel_id: string;
    content: string;
    author: { display_name: string | null; username: string };
  };
}

export function useDesktopNotifications(): void {
  const { state } = useApp();
  const isAuthenticated = !!state.auth.user;

  useEffect(() => {
    if (!isAuthenticated) return;

    // Request Web Notification permission (browser fallback)
    if (
      typeof Notification !== "undefined" &&
      Notification.permission === "default"
    ) {
      void Notification.requestPermission();
    }

    const ws = getWsClient();

    const unsub = ws.on<MessageCreatedPayload>(
      ServerEvent.MESSAGE_CREATED,
      ({ message }) => {
        // Only notify if window is not focused
        if (document.visibilityState === "visible") return;

        const authorName = message.author.display_name ?? message.author.username;
        const preview =
          message.content.length > 80
            ? `${message.content.slice(0, 77)}…`
            : message.content;
        const title = `New message from ${authorName}`;

        // Electron desktop: use native notification via IPC
        if (
          typeof window !== "undefined" &&
          "constelliaDesktop" in window &&
          typeof (window as { constelliaDesktop?: { showNotification?: (t: string, b: string) => void } })
            .constelliaDesktop?.showNotification === "function"
        ) {
          (window as { constelliaDesktop: { showNotification: (t: string, b: string) => void } })
            .constelliaDesktop.showNotification(title, preview);
          return;
        }

        // Browser Web Notifications fallback
        if (
          typeof Notification !== "undefined" &&
          Notification.permission === "granted"
        ) {
          void new Notification(title, {
            body: preview,
            icon: "/icon.png",
            tag: message.channel_id, // Replace previous notification for same channel
          });
        }
      },
    );

    return unsub;
  }, [isAuthenticated]);
}
