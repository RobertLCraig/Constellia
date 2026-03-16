/**
 * Message screen for a channel.
 * Real-time messages via WebSocket, cursor-based load-more.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import {
  View, Text, FlatList, TextInput, Pressable, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator,
} from "react-native";
import { useLocalSearchParams, Stack } from "expo-router";
import { api, getAccessToken, type ApiResponse } from "../../../src/lib/api";
import { getWsClient } from "../../../src/lib/ws";
import { ServerEvent, ClientEvent } from "@constellia/shared";

interface Message {
  id: string;
  channel_id: string;
  author_id: string;
  content: string;
  created_at: string;
  author: { id: string; username: string; display_name: string | null };
}

export default function ChannelScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [oldestId, setOldestId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList>(null);

  const load = useCallback(async (before?: string) => {
    if (!id) return;
    try {
      const qs = before ? `?before=${before}&limit=50` : `?limit=50`;
      const res = await api().get<ApiResponse<{ messages: Message[]; has_more: boolean; oldest_id: string | null }>>(
        `/api/v1/channels/${id}/messages${qs}`,
      );
      const { messages: fetched, has_more, oldest_id } = res.data;
      setMessages((prev) => (before ? [...fetched, ...prev] : fetched));
      setHasMore(has_more);
      setOldestId(oldest_id);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    setMessages([]); setHasMore(false); setOldestId(null); setLoading(true);
    void load();

    const ws = getWsClient();
    ws.send({ event: ClientEvent.CHANNEL_JOIN, payload: { channel_id: id } });

    const unsubNew = ws.on<{ message: Message }>(ServerEvent.MESSAGE_CREATED, ({ message }) => {
      if (message.channel_id !== id) return;
      setMessages((prev) => [...prev, message]);
      listRef.current?.scrollToEnd({ animated: true });
    });
    const unsubDel = ws.on<{ message_id: string; channel_id: string }>(ServerEvent.MESSAGE_DELETED, ({ message_id, channel_id }) => {
      if (channel_id !== id) return;
      setMessages((prev) => prev.filter((m) => m.id !== message_id));
    });

    return () => { unsubNew(); unsubDel(); };
  }, [id, load]);

  const sendMessage = async () => {
    const content = input.trim();
    if (!content || sending || !id) return;
    setSending(true);
    try {
      await api().post(`/api/v1/channels/${id}/messages`, { content });
      setInput("");
    } catch { /* Phase 2: toast error */ }
    finally { setSending(false); }
  };

  const renderItem = ({ item }: { item: Message }) => {
    const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(item.created_at));
    return (
      <View style={s.msgRow} accessibilityLabel={`Message from ${item.author.display_name ?? item.author.username}: ${item.content}`}>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{(item.author.display_name ?? item.author.username).slice(0, 2).toUpperCase()}</Text>
        </View>
        <View style={s.msgBody}>
          <View style={s.msgMeta}>
            <Text style={s.msgAuthor}>{item.author.display_name ?? item.author.username}</Text>
            <Text style={s.msgTime}>{time}</Text>
          </View>
          <Text style={s.msgContent} selectable>{item.content}</Text>
        </View>
      </View>
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: `#${name ?? id}` }} />
      <KeyboardAvoidingView style={s.container} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
        {loading ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator color="#7c6af7" />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            style={s.list}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            ListHeaderComponent={
              hasMore ? (
                <Pressable style={s.loadMore} onPress={() => oldestId && void load(oldestId)}>
                  <Text style={{ color: "#7c6af7", fontWeight: "600" }}>Load earlier messages</Text>
                </Pressable>
              ) : null
            }
            ListEmptyComponent={
              <View style={{ padding: 40, alignItems: "center" }}>
                <Text style={{ color: "#718096" }}>No messages yet. Say something!</Text>
              </View>
            }
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            accessibilityRole="list"
            accessibilityLabel="Message history"
          />
        )}
        <View style={s.inputRow}>
          <TextInput
            style={s.input}
            value={input}
            onChangeText={setInput}
            placeholder={`Message #${name ?? id}`}
            placeholderTextColor="#718096"
            multiline
            maxLength={4000}
            returnKeyType="send"
            blurOnSubmit={false}
            onSubmitEditing={() => void sendMessage()}
            accessibilityLabel={`Message #${name ?? id}`}
          />
          <Pressable
            style={({ pressed }) => [s.sendBtn, pressed && { opacity: 0.8 }]}
            onPress={() => void sendMessage()}
            disabled={!input.trim() || sending}
            accessibilityRole="button"
            accessibilityLabel="Send message"
          >
            <Text style={s.sendText}>Send</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#1a1b26" },
  list: { flex: 1 },
  loadMore: { padding: 16, alignItems: "center" },
  msgRow: { flexDirection: "row", gap: 10, padding: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#7c6af7", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  avatarText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  msgBody: { flex: 1 },
  msgMeta: { flexDirection: "row", alignItems: "baseline", gap: 8, marginBottom: 2 },
  msgAuthor: { color: "#e2e8f0", fontWeight: "700", fontSize: 14 },
  msgTime: { color: "#718096", fontSize: 11 },
  msgContent: { color: "#e2e8f0", fontSize: 14, lineHeight: 20 },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: "#2d2e4a" },
  input: { flex: 1, backgroundColor: "#13141f", borderRadius: 8, borderWidth: 1, borderColor: "#2d2e4a", padding: 10, color: "#e2e8f0", fontSize: 14, maxHeight: 120 },
  sendBtn: { backgroundColor: "#7c6af7", borderRadius: 8, padding: 10, justifyContent: "center" },
  sendText: { color: "#fff", fontWeight: "700", fontSize: 14 },
});
