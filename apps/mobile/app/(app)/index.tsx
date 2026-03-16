/**
 * Communities screen — lists communities the user belongs to.
 * Tap → navigate to channels for that community.
 */

import { useState, useEffect, useCallback } from "react";
import { View, Text, FlatList, Pressable, StyleSheet, Alert, ActivityIndicator, RefreshControl } from "react-native";
import { router } from "expo-router";
import { api, type ApiResponse } from "../../src/lib/api";

interface Community {
  id: string;
  name: string;
  description: string | null;
  role: string;
}

export default function CommunitiesScreen() {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api().get<ApiResponse<{ communities: Community[] }>>("/api/v1/communities");
      setCommunities(res.data.communities);
    } catch {
      Alert.alert("Error", "Failed to load communities.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const onRefresh = () => { setRefreshing(true); void load(); };

  const initials = (name: string) =>
    name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#1a1b26" }}>
        <ActivityIndicator color="#7c6af7" />
      </View>
    );
  }

  return (
    <FlatList
      style={s.list}
      data={communities}
      keyExtractor={(item) => item.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#7c6af7" />}
      ListEmptyComponent={
        <View style={s.empty}>
          <Text style={s.emptyText}>No communities yet.</Text>
          <Text style={s.emptyText}>Ask for an invite link to join one.</Text>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          style={({ pressed }) => [s.item, pressed && s.itemPressed]}
          onPress={() => router.push({ pathname: "/(app)/community/[id]", params: { id: item.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${item.name}${item.role === "owner" ? ", you are the owner" : ""}`}
        >
          <View style={s.avatar}>
            <Text style={s.avatarText}>{initials(item.name)}</Text>
          </View>
          <View style={s.itemInfo}>
            <Text style={s.itemName}>{item.name}</Text>
            {item.description && <Text style={s.itemDesc} numberOfLines={1}>{item.description}</Text>}
          </View>
        </Pressable>
      )}
    />
  );
}

const s = StyleSheet.create({
  list: { flex: 1, backgroundColor: "#1a1b26" },
  item: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderBottomWidth: 1, borderBottomColor: "#1e1f2e" },
  itemPressed: { backgroundColor: "rgba(255,255,255,0.05)" },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#7c6af7", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  itemInfo: { flex: 1 },
  itemName: { color: "#e2e8f0", fontWeight: "700", fontSize: 16 },
  itemDesc: { color: "#a0aec0", fontSize: 13, marginTop: 2 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 40, marginTop: 60 },
  emptyText: { color: "#718096", fontSize: 15, textAlign: "center" },
});
