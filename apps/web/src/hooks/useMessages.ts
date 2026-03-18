/**
 * Fetch and manage messages for a channel.
 * Appends new messages from WebSocket in real-time.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { api, type ApiResponse } from "../lib/api";
import { wsClient } from "../lib/ws";
import { ServerEvent, ClientEvent } from "@constellia/shared";
import { joinChannel } from "@constellia/api-client";

export interface MessageAttachment {
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
}

export interface MessageReaction {
  id: string;
  emoji: string;
  user_id: string;
  user: { id: string; username: string; display_name: string | null };
}

export interface Message {
  id: string;
  channel_id: string;
  author_id: string;
  thread_id: string | null;
  content: string;
  content_encrypted: boolean;
  edited_at: string | null;
  pinned_at: string | null;
  pinned_by: string | null;
  created_at: string;
  author: {
    id: string;
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    nickname: string | null;
  };
  thread?: {
    id: string;
    content: string;
    author: { id: string; username: string; display_name: string | null };
  } | null;
  reply_count?: number;
  attachments: MessageAttachment[];
  reactions: MessageReaction[];
}

export function useMessages(channelId: string | null) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [oldestId, setOldestId] = useState<string | null>(null);
  const channelRef = useRef(channelId);
  channelRef.current = channelId;

  const load = useCallback(async (before?: string) => {
    if (!channelId) return;
    setLoading(true);
    try {
      const qs = before ? `?before=${before}&limit=50` : `?limit=50`;
      const res = await api.get<ApiResponse<{ messages: Message[]; has_more: boolean; oldest_id: string | null }>>(
        `/api/v1/channels/${channelId}/messages${qs}`,
      );
      const { messages: fetched, has_more, oldest_id } = res.data;
      setMessages((prev) => (before ? [...fetched, ...prev] : fetched));
      setHasMore(has_more);
      setOldestId(oldest_id);
    } catch { /* handled by UI */ }
    finally { setLoading(false); }
  }, [channelId]);

  useEffect(() => {
    if (!channelId) {
      setMessages([]);
      return;
    }
    setMessages([]);
    setHasMore(false);
    setOldestId(null);
    void load();

    // Register WS handlers BEFORE joinChannel to prevent race condition
    const handleNew = (payload: unknown) => {
      const { message } = payload as { message: Message; community_id: string };
      if (message.channel_id !== channelRef.current) return;
      // Deduplicate — message may arrive via both channel and community topics
      setMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });
    };

    const handleUpdated = (payload: unknown) => {
      const { message } = payload as { message: Message };
      if (message.channel_id !== channelRef.current) return;
      setMessages((prev) => prev.map((m) => m.id === message.id ? message : m));
    };

    const handleDeleted = (payload: unknown) => {
      const { message_id, channel_id } = payload as { message_id: string; channel_id: string };
      if (channel_id !== channelRef.current) return;
      setMessages((prev) => prev.filter((m) => m.id !== message_id));
    };

    const handleReactionAdded = (payload: unknown) => {
      const { message_id, channel_id, reaction } = payload as {
        message_id: string; channel_id: string;
        reaction: { emoji: string; user_id: string; user: MessageReaction["user"] };
      };
      if (channel_id !== channelRef.current) return;
      setMessages((prev) => prev.map((m) => {
        if (m.id !== message_id) return m;
        const exists = m.reactions.some((r) => r.emoji === reaction.emoji && r.user_id === reaction.user_id);
        if (exists) return m;
        return { ...m, reactions: [...m.reactions, { id: `${reaction.user_id}-${reaction.emoji}`, ...reaction }] };
      }));
    };

    const handleReactionRemoved = (payload: unknown) => {
      const { message_id, channel_id, emoji, user_id } = payload as {
        message_id: string; channel_id: string; emoji: string; user_id: string;
      };
      if (channel_id !== channelRef.current) return;
      setMessages((prev) => prev.map((m) => {
        if (m.id !== message_id) return m;
        return { ...m, reactions: m.reactions.filter((r) => !(r.emoji === emoji && r.user_id === user_id)) };
      }));
    };

    const handlePinned = (payload: unknown) => {
      const { message, channel_id } = payload as { message: { id: string; pinned_at: string; pinned_by: string }; channel_id: string };
      if (channel_id !== channelRef.current) return;
      setMessages((prev) => prev.map((m) => m.id === message.id ? { ...m, pinned_at: message.pinned_at, pinned_by: message.pinned_by } : m));
    };

    const handleUnpinned = (payload: unknown) => {
      const { message_id, channel_id } = payload as { message_id: string; channel_id: string };
      if (channel_id !== channelRef.current) return;
      setMessages((prev) => prev.map((m) => m.id === message_id ? { ...m, pinned_at: null, pinned_by: null } : m));
    };

    // Phase 12: live nickname sync — update message authors when nickname changes
    const handleMemberUpdated = (payload: unknown) => {
      const { user_id, nickname } = payload as { user_id: string; community_id: string; nickname?: string | null };
      if (nickname === undefined) return; // only update when nickname is in the payload
      setMessages((prev) => prev.map((m) =>
        m.author_id === user_id ? { ...m, author: { ...m.author, nickname: nickname ?? null } } : m,
      ));
    };

    const unsubNew = wsClient.on(ServerEvent.MESSAGE_CREATED, handleNew);
    const unsubUpd = wsClient.on(ServerEvent.MESSAGE_UPDATED, handleUpdated);
    const unsubDel = wsClient.on(ServerEvent.MESSAGE_DELETED, handleDeleted);
    const unsubReactAdd = wsClient.on(ServerEvent.MESSAGE_REACTION_ADDED, handleReactionAdded);
    const unsubReactRm = wsClient.on(ServerEvent.MESSAGE_REACTION_REMOVED, handleReactionRemoved);
    const unsubPin = wsClient.on(ServerEvent.MESSAGE_PINNED, handlePinned);
    const unsubUnpin = wsClient.on(ServerEvent.MESSAGE_UNPINNED, handleUnpinned);
    const unsubMemberUpd = wsClient.on(ServerEvent.MEMBER_UPDATED, handleMemberUpdated);

    // NOW join channel topic (handlers already registered)
    joinChannel(wsClient, channelId);

    // Re-join on reconnect so channel subscription is restored
    const unsubReconnect = wsClient.on("_connected", () => {
      joinChannel(wsClient, channelId);
    });

    return () => {
      unsubNew();
      unsubUpd();
      unsubDel();
      unsubReactAdd();
      unsubReactRm();
      unsubPin();
      unsubUnpin();
      unsubMemberUpd();
      unsubReconnect();
      // Tell server to clean up channel subscription
      if (wsClient.isConnected()) {
        wsClient.send({ event: ClientEvent.CHANNEL_LEAVE, payload: { channel_id: channelId } });
      }
    };
  }, [channelId, load]);

  const loadMore = () => {
    if (oldestId) void load(oldestId);
  };

  const sendMessage = async (content: string, attachmentIds?: string[], replyTo?: string): Promise<void> => {
    if (!channelId) return;
    const res = await api.post<ApiResponse<{ message: Message }>>(
      `/api/v1/channels/${channelId}/messages`,
      {
        content,
        ...(attachmentIds?.length ? { attachment_ids: attachmentIds } : {}),
        ...(replyTo ? { reply_to: replyTo } : {}),
      },
    );
    // Optimistically add the message from the REST response so the sender
    // sees it immediately — dedup in handleNew prevents double-add from WS.
    const message = res.data.message;
    setMessages((prev) => {
      if (prev.some((m) => m.id === message.id)) return prev;
      return [...prev, message];
    });
  };

  const editMessage = async (messageId: string, content: string): Promise<void> => {
    if (!channelId) return;
    await api.patch(`/api/v1/channels/${channelId}/messages/${messageId}`, { content });
  };

  const deleteMessage = async (messageId: string): Promise<void> => {
    if (!channelId) return;
    await api.delete(`/api/v1/channels/${channelId}/messages/${messageId}`);
  };

  const addReaction = async (messageId: string, emoji: string): Promise<void> => {
    if (!channelId) return;
    await api.put(`/api/v1/channels/${channelId}/messages/${messageId}/reactions/${encodeURIComponent(emoji)}`, {});
  };

  const removeReaction = async (messageId: string, emoji: string): Promise<void> => {
    if (!channelId) return;
    await api.delete(`/api/v1/channels/${channelId}/messages/${messageId}/reactions/${encodeURIComponent(emoji)}`);
  };

  const pinMessage = async (messageId: string): Promise<void> => {
    if (!channelId) return;
    await api.post(`/api/v1/channels/${channelId}/messages/${messageId}/pin`, {});
  };

  const unpinMessage = async (messageId: string): Promise<void> => {
    if (!channelId) return;
    await api.delete(`/api/v1/channels/${channelId}/messages/${messageId}/pin`);
  };

  return {
    messages, loading, hasMore, loadMore,
    sendMessage, editMessage, deleteMessage,
    addReaction, removeReaction,
    pinMessage, unpinMessage,
  };
}
