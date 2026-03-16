/**
 * OAuth deep-link callback screen.
 *
 * Handles: constellia://auth-callback?oauth_code=<code>
 *          constellia://auth-callback?oauth_error=<reason>
 *
 * Expo Router picks this up because the file is at app/(auth)/oauth-callback.tsx
 * and the deep-link path segment matches "oauth-callback".
 * Register it in app.json:  { "expo": { "scheme": "constellia" } }
 */

import { useEffect } from "react";
import { View, Text, ActivityIndicator, StyleSheet, Alert } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { api, setAccessToken, type ApiResponse } from "../../src/lib/api";
import { connectWs } from "../../src/lib/ws";
import { registerPushToken } from "../../src/lib/notifications";
import {
  isBiometricAvailable, isBiometricEnabled, setBiometricEnabled,
  getSupportedBiometricType,
} from "../../src/lib/biometrics";

const REFRESH_TOKEN_KEY = "constellia_refresh_token";

interface OAuthExchangeResponse {
  user: { id: string; username: string; display_name: string | null; avatar_url: string | null };
  access_token: string;
  refresh_token: string;
  expires_at: string;
}

export default function OAuthCallbackScreen() {
  const { oauth_code, oauth_error } = useLocalSearchParams<{
    oauth_code?: string;
    oauth_error?: string;
  }>();

  useEffect(() => {
    if (oauth_error) {
      const msg = String(oauth_error).replace(/_/g, " ");
      Alert.alert("Sign-in Failed", `OAuth error: ${msg}`, [
        { text: "OK", onPress: () => router.replace("/(auth)/login") },
      ]);
      return;
    }

    if (!oauth_code) {
      router.replace("/(auth)/login");
      return;
    }

    void (async () => {
      try {
        const res = await api().post<ApiResponse<OAuthExchangeResponse>>(
          "/api/v1/auth/oauth/exchange",
          { code: oauth_code },
        );
        const { access_token, refresh_token } = res.data;

        await setAccessToken(access_token);
        await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refresh_token);
        connectWs();

        void registerPushToken((url, data) => api().put(url, data));

        // Offer biometric opt-in on first OAuth login
        const available = await isBiometricAvailable();
        const alreadyEnabled = await isBiometricEnabled();
        if (available && !alreadyEnabled) {
          const type = await getSupportedBiometricType();
          Alert.alert(
            `Enable ${type}?`,
            `Use ${type} to unlock Constellia on future launches.`,
            [
              { text: "Not now", style: "cancel" },
              { text: "Enable", onPress: () => void setBiometricEnabled(true) },
            ],
          );
        }

        router.replace("/(app)");
      } catch {
        Alert.alert("Sign-in Failed", "Could not complete OAuth sign-in. Please try again.", [
          { text: "OK", onPress: () => router.replace("/(auth)/login") },
        ]);
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={s.container}>
      <ActivityIndicator size="large" color="#7c6af7" />
      <Text style={s.text}>Completing sign-in…</Text>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: "#1a1b26",
    justifyContent: "center", alignItems: "center", gap: 16,
  },
  text: { color: "#a0aec0", fontSize: 15 },
});
