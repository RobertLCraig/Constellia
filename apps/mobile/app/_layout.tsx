/**
 * Root layout — Expo Router.
 * Initialises API client and auth state on mount.
 */

import { useEffect, useState } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View, ActivityIndicator } from "react-native";
import { initApiClient, getAccessToken, api } from "../src/lib/api";
import { registerPushToken } from "../src/lib/notifications";

export default function RootLayout() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    initApiClient()
      .then(async () => {
        // If user is already logged in, register push token immediately
        if (getAccessToken()) {
          const client = api();
          await registerPushToken((path, body) =>
            client.put(path, body as Record<string, unknown>),
          ).catch(() => { });
        }
      })
      .catch(() => { })
      .finally(() => setReady(true));
  }, []);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#1a1b26" }}>
        <ActivityIndicator color="#7c6af7" />
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: "#1e1f2e" },
          headerTintColor: "#e2e8f0",
          headerTitleStyle: { fontWeight: "700" },
          contentStyle: { backgroundColor: "#1a1b26" },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="setup" options={{ title: "Connect to Server", headerBackVisible: false }} />
        <Stack.Screen name="(auth)/login" options={{ title: "Sign In", headerBackVisible: false }} />
        <Stack.Screen name="(auth)/register" options={{ title: "Create Account", headerBackVisible: false }} />
        <Stack.Screen name="(app)" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}
