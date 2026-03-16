/**
 * Channel list screen for a community.
 */

import { useState, useEffect, useCallback } from "react";
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { useLocalSearchParams, router, Stack } from "expo-router";
import { api, type ApiResponse } from "../../../src/lib/api";

interface Channel { id: string; name: string; type: string; }
interface Community { id: string; name: string; }

export default function CommunityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [communityName, setCommunityName] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [commRes, chanRes] = await Promise.all([
        api().get<ApiResponse<{ community: Community }>>(`/api/v1/communities/${id}`),
        api().get<ApiResponse<{ channels: Channel[] }>>(`/api/v1/communities/${id}/channels`),
      ]);
      setCommunityName(commRes.data.community.name);
      setChannels(chanRes.data.channels);
    } catch { /* handled silently */ }
    finally { setLoading(false); }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#1a1b26" }}>
        <ActivityIndicator color="#7c6af7" />
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: communityName }} />
      <FlatList
        style={s.list}
        data={channels}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          <View style={{ padding: 40, alignItems: "center" }}>
            <Text style={{ color: "#718096" }}>No channels yet.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [s.item, pressed && s.pressed]}
            onPress={() => router.push({ pathname: "/(app)/channel/[id]", params: { id: item.id, name: item.name } })}
            accessibilityRole="button"
            accessibilityLabel={`Channel ${item.name}`}
          >
            <Text style={s.hash} aria-hidden># </Text>
            <Text style={s.name}>{item.name}</Text>
          </Pressable>
        )}
      />
    </>
  );
}

const s = StyleSheet.create({
  list: { flex: 1, backgroundColor: "#1a1b26" },
  item: { flexDirection: "row", alignItems: "center", padding: 14, borderBottomWidth: 1, borderBottomColor: "#1e1f2e" },
  pressed: { backgroundColor: "rgba(255,255,255,0.05)" },
  hash: { color: "#a0aec0", fontSize: 16, fontWeight: "700", marginRight: 6 },
  name: { color: "#e2e8f0", fontSize: 15 },
});
