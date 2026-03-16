/**
 * Hook for E2E-encrypted direct message conversations.
 *
 * Provides:
 *  - conversations list (with decrypted last-message preview)
 *  - messages for the active conversation (decrypted)
 *  - sendDm — encrypt + POST
 *  - WS subscription for DIRECT_MESSAGE_CREATED
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { api, type ApiResponse } from "../lib/api";
import { wsClient } from "../lib/ws";
import { encryptDm, decryptDm, type DmPayload, type X3DHHeader } from "../lib/e2e";
import type { MessageHeader } from "@constellia/crypto";

export interface DmConversation {
  id: string;
  peer: {
    id: string;
    username: string;
    display_name: string | null;
    avatar_url: string | null;
  };
  last_message_at: string | null;
  lastPreview?: string;
}

export interface DmMessage {
  id: string;
  sender_id: string;
  sender_username?: string;
  sender_display_name?: string | null;
  created_at: string;
  deleted_at: string | null;
  plaintext?: string;
  decryptError?: boolean;
}

interface RawDmMessage {
  id: string;
  sender_id: string;
  sender_username?: string;
  sender_display_name?: string | null;
  created_at: string;
  deleted_at: string | null;
  ciphertext: string;
  iv: string;
  dr_header: MessageHeader;
  x3dh_header: X3DHHeader | null;
}

interface WsDmEvent {
  conversationId: string;
  message: RawDmMessage;
}

async function safeDecrypt(senderId: string, raw: RawDmMessage): Promise<DmMessage> {
  try {
    const plaintext = await decryptDm(senderId, {
      ciphertext:  raw.ciphertext,
      iv:          raw.iv,
      dr_header:   raw.dr_header,
      x3dh_header: raw.x3dh_header,
    });
    return { ...raw, plaintext };
  } catch {
    return { ...raw, decryptError: true };
  }
}

export function useDms(myUserId: string | null) {
  const [conversations, setConversations] = useState<DmConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DmMessage[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const activeConvIdRef = useRef<string | null>(null);
  activeConvIdRef.current = activeConvId;

  // ── Load conversations ────────────────────────────────────────────────────

  const loadConversations = useCallback(async () => {
    if (!myUserId) return;
    setLoadingConvs(true);
    try {
      const res = await api.get<ApiResponse<{ conversations: DmConversation[] }>>(
        "/api/v1/conversations"
      );
      setConversations(res.data.conversations);
    } catch {
      // ignore
    } finally {
      setLoadingConvs(false);
    }
  }, [myUserId]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  // ── Load messages for active conversation ─────────────────────────────────

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    api
      .get<ApiResponse<{ messages: RawDmMessage[] }>>(
        `/api/v1/conversations/${activeConvId}/messages`
      )
      .then(async (res) => {
        const decrypted = await Promise.all(
          res.data.messages.map((m) => safeDecrypt(m.sender_id, m))
        );
        setMessages(decrypted);
      })
      .catch(() => { })
      .finally(() => setLoadingMsgs(false));
  }, [activeConvId]);

  // ── WS: incoming DMs ──────────────────────────────────────────────────────

  useEffect(() => {
    const unsub = wsClient.on<WsDmEvent>("DIRECT_MESSAGE_CREATED", async ({ conversationId, message }) => {
      // Update conversations list (bring to top)
      setConversations((prev) => {
        const existing = prev.find((c) => c.id === conversationId);
        if (existing) {
          return [
            { ...existing, last_message_at: message.created_at },
            ...prev.filter((c) => c.id !== conversationId),
          ];
        }
        // New conversation not yet in list — reload
        void loadConversations();
        return prev;
      });

      // Append to messages if this conversation is active
      if (activeConvIdRef.current === conversationId) {
        const decrypted = await safeDecrypt(message.sender_id, message);
        setMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, decrypted];
        });
      }
    });
    return unsub;
  }, [loadConversations]);

  // ── Send a DM ─────────────────────────────────────────────────────────────

  const sendDm = useCallback(
    async (conversationId: string, peerUserId: string, plaintext: string): Promise<void> => {
      const payload: DmPayload = await encryptDm(peerUserId, plaintext);
      await api.post(`/api/v1/conversations/${conversationId}/messages`, payload);
    },
    []
  );

  /**
   * Create a new conversation with a user (by their userId) and send the first message.
   * Returns the conversation ID.
   */
  const startConversation = useCallback(
    async (peerUserId: string, plaintext: string): Promise<string> => {
      const payload: DmPayload = await encryptDm(peerUserId, plaintext);
      const res = await api.post<ApiResponse<{ conversation: { id: string }; message: RawDmMessage }>>(
        `/api/v1/conversations/${peerUserId}`,
        payload
      );
      const convId = res.data.conversation.id;
      // Reload conversations to get the full peer info
      void loadConversations();
      return convId;
    },
    [loadConversations]
  );

  return {
    conversations,
    loadingConvs,
    activeConvId,
    setActiveConvId,
    messages,
    loadingMsgs,
    sendDm,
    startConversation,
  };
}
