/**
 * Server URL setup screen (first launch).
 */

import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, Alert } from "react-native";
import { router } from "expo-router";
import { setServerUrl } from "../src/lib/api";

export default function SetupScreen() {
  const [url, setUrl] = useState("http://localhost:3000");
  const [loading, setLoading] = useState(false);

  const handleConnect = async () => {
    const trimmed = url.trim().replace(/\/$/, "");
    if (!trimmed) { Alert.alert("Please enter a server URL."); return; }
    try { new URL(trimmed); } catch {
      Alert.alert("Invalid URL", "Please enter a valid URL like https://chat.example.com");
      return;
    }
    setLoading(true);
    try {
      // Health check
      const res = await fetch(`${trimmed}/health`);
      if (!res.ok) throw new Error("Server not reachable");
      await setServerUrl(trimmed);
      router.replace("/(auth)/login");
    } catch {
      Alert.alert("Cannot connect", "Could not reach the server. Check the URL and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container} accessibilityViewIsModal>
      <Text style={styles.title} accessibilityRole="header">Welcome to Constellia</Text>
      <Text style={styles.subtitle}>Enter your server URL to get started.</Text>
      <Text style={styles.label} nativeID="server-url-label">Server URL</Text>
      <TextInput
        style={styles.input}
        value={url}
        onChangeText={setUrl}
        placeholder="https://chat.example.com"
        placeholderTextColor="#718096"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        accessibilityLabelledBy="server-url-label"
        accessibilityLabel="Server URL"
        returnKeyType="go"
        onSubmitEditing={() => void handleConnect()}
      />
      <Pressable
        style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
        onPress={() => void handleConnect()}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={loading ? "Connecting…" : "Connect"}
      >
        <Text style={styles.btnText}>{loading ? "Connecting…" : "Connect"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: "center", backgroundColor: "#1a1b26" },
  title: { fontSize: 24, fontWeight: "700", color: "#e2e8f0", marginBottom: 8 },
  subtitle: { fontSize: 15, color: "#a0aec0", marginBottom: 24 },
  label: { fontSize: 14, fontWeight: "600", color: "#a0aec0", marginBottom: 6 },
  input: {
    backgroundColor: "#13141f", borderRadius: 8, borderWidth: 1, borderColor: "#2d2e4a",
    padding: 12, color: "#e2e8f0", fontSize: 15, marginBottom: 16,
  },
  btn: { backgroundColor: "#7c6af7", borderRadius: 8, padding: 14, alignItems: "center" },
  btnPressed: { opacity: 0.8 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
