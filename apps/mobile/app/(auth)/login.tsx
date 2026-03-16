import { useState, useEffect } from "react";
import {
  View, Text, TextInput, Pressable, StyleSheet, Alert, ScrollView,
} from "react-native";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import {
  api, setAccessToken, getServerUrl, type ApiResponse,
} from "../../src/lib/api";
import { connectWs } from "../../src/lib/ws";
import { registerPushToken } from "../../src/lib/notifications";
import {
  isBiometricAvailable, isBiometricEnabled, setBiometricEnabled,
  getSupportedBiometricType, attemptBiometricUnlock,
} from "../../src/lib/biometrics";
import { fetchEnabledProviders, initiateOAuth } from "../../src/lib/oauth";

const REFRESH_TOKEN_KEY = "constellia_refresh_token";

interface LoginData {
  mfa_required: boolean;
  mfa_token?: string;
  user?: { id: string; username: string; display_name: string | null };
  access_token?: string;
  refresh_token?: string;
}

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaToken, setMfaToken] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [enabledProviders, setEnabledProviders] = useState<string[]>([]);
  const [oauthLoading, setOauthLoading] = useState<string | null>(null);

  // Biometric auto-unlock on mount
  useEffect(() => {
    void (async () => {
      const unlocked = await attemptBiometricUnlock();
      if (unlocked) {
        // Try to restore session from stored refresh token
        const stored = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
        if (stored) {
          try {
            const res = await api().post<ApiResponse<{ access_token: string; refresh_token: string }>>(
              "/api/v1/auth/refresh",
              { refresh_token: stored },
            );
            await setAccessToken(res.data.access_token);
            await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, res.data.refresh_token);
            connectWs();
            router.replace("/(app)");
          } catch {
            // Refresh failed — fall through to manual login
          }
        }
      }
    })();

    void fetchEnabledProviders().then(setEnabledProviders);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const offerBiometricOptIn = async () => {
    const available = await isBiometricAvailable();
    const alreadyEnabled = await isBiometricEnabled();
    if (!available || alreadyEnabled) return;
    const type = await getSupportedBiometricType();
    Alert.alert(
      `Enable ${type}?`,
      `Use ${type} to unlock Constellia on future launches.`,
      [
        { text: "Not now", style: "cancel" },
        {
          text: "Enable",
          onPress: async () => {
            await setBiometricEnabled(true);
          },
        },
      ],
    );
  };

  const afterLogin = async (accessToken: string, refreshToken: string) => {
    await setAccessToken(accessToken);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
    connectWs();
    void registerPushToken(
      (url, data) => api().put(url, data),
    );
    await offerBiometricOptIn();
    router.replace("/(app)");
  };

  const handleLogin = async () => {
    if (!email.trim() || !password) return;
    setLoading(true);
    try {
      const res = await api().post<ApiResponse<LoginData>>("/api/v1/auth/login", {
        email: email.trim(), password,
      });
      const data = res.data;
      if (data.mfa_required && data.mfa_token) {
        setMfaToken(data.mfa_token);
        setMfaRequired(true);
        return;
      }
      if (data.access_token && data.refresh_token) {
        await afterLogin(data.access_token, data.refresh_token);
      }
    } catch (e: unknown) {
      const msg = (e as { error?: { message?: string } })?.error?.message ?? "Login failed.";
      Alert.alert("Sign In Failed", msg);
    } finally {
      setLoading(false);
    }
  };

  const handleMfa = async () => {
    setLoading(true);
    try {
      const res = await api().post<ApiResponse<LoginData>>("/api/v1/auth/mfa/verify", {
        mfa_token: mfaToken, code: mfaCode,
      });
      const data = res.data;
      if (data.access_token && data.refresh_token) {
        await afterLogin(data.access_token, data.refresh_token);
      }
    } catch {
      Alert.alert("Invalid Code", "Please check your code and try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider: string) => {
    setOauthLoading(provider);
    try {
      const serverUrl = await getServerUrl();
      await initiateOAuth(provider, serverUrl);
    } catch {
      Alert.alert("OAuth Failed", `Could not start ${provider} sign-in.`);
      setOauthLoading(null);
    }
  };

  if (mfaRequired) {
    return (
      <View style={s.container}>
        <Text style={s.title} accessibilityRole="header">Two-Factor Authentication</Text>
        <Text style={s.label} nativeID="mfa-label">Authentication Code</Text>
        <TextInput
          style={s.input}
          value={mfaCode}
          onChangeText={setMfaCode}
          keyboardType="number-pad"
          maxLength={6}
          autoFocus
          accessibilityLabel="Authentication Code"
          accessibilityLabelledBy="mfa-label"
          returnKeyType="go"
          onSubmitEditing={() => void handleMfa()}
        />
        <Pressable
          style={({ pressed }) => [s.btn, pressed && s.btnP]}
          onPress={() => void handleMfa()}
          disabled={loading}
          accessibilityRole="button"
        >
          <Text style={s.btnT}>{loading ? "Verifying…" : "Verify"}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
      <Text style={s.title} accessibilityRole="header">Sign In</Text>

      {enabledProviders.length > 0 && (
        <View style={s.oauthGroup}>
          {enabledProviders.map((provider) => (
            <Pressable
              key={provider}
              style={({ pressed }) => [s.oauthBtn, pressed && s.btnP]}
              onPress={() => void handleOAuth(provider)}
              disabled={loading || !!oauthLoading}
              accessibilityRole="button"
              accessibilityLabel={`Sign in with ${provider}`}
            >
              <Text style={s.oauthBtnT}>
                {oauthLoading === provider
                  ? "Opening…"
                  : `Continue with ${provider.charAt(0).toUpperCase()}${provider.slice(1)}`}
              </Text>
            </Pressable>
          ))}
          <View style={s.divider}>
            <View style={s.dividerLine} />
            <Text style={s.dividerText}>or</Text>
            <View style={s.dividerLine} />
          </View>
        </View>
      )}

      <Text style={s.label} nativeID="email-label">Email</Text>
      <TextInput
        style={s.input}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabelledBy="email-label"
        accessibilityLabel="Email"
        returnKeyType="next"
      />
      <Text style={s.label} nativeID="pass-label">Password</Text>
      <TextInput
        style={s.input}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        accessibilityLabelledBy="pass-label"
        accessibilityLabel="Password"
        returnKeyType="go"
        onSubmitEditing={() => void handleLogin()}
      />
      <Pressable
        style={({ pressed }) => [s.btn, pressed && s.btnP]}
        onPress={() => void handleLogin()}
        disabled={loading || !!oauthLoading}
        accessibilityRole="button"
      >
        <Text style={s.btnT}>{loading ? "Signing in…" : "Sign In"}</Text>
      </Pressable>
      <Pressable
        onPress={() => router.push("/(auth)/register")}
        accessibilityRole="link"
        style={{ marginTop: 16, alignItems: "center" }}
      >
        <Text style={{ color: "#7c6af7", fontWeight: "600" }}>Create an account</Text>
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, justifyContent: "center", backgroundColor: "#1a1b26" },
  title: { fontSize: 22, fontWeight: "700", color: "#e2e8f0", marginBottom: 20 },
  label: { fontSize: 14, fontWeight: "600", color: "#a0aec0", marginBottom: 6 },
  input: {
    backgroundColor: "#13141f", borderRadius: 8, borderWidth: 1,
    borderColor: "#2d2e4a", padding: 12, color: "#e2e8f0", fontSize: 15, marginBottom: 14,
  },
  btn: { backgroundColor: "#7c6af7", borderRadius: 8, padding: 14, alignItems: "center", marginTop: 4 },
  btnP: { opacity: 0.8 },
  btnT: { color: "#fff", fontWeight: "700", fontSize: 15 },
  oauthGroup: { marginBottom: 8 },
  oauthBtn: {
    backgroundColor: "#13141f", borderRadius: 8, borderWidth: 1,
    borderColor: "#2d2e4a", padding: 13, alignItems: "center", marginBottom: 10,
  },
  oauthBtnT: { color: "#e2e8f0", fontWeight: "600", fontSize: 14 },
  divider: { flexDirection: "row", alignItems: "center", marginVertical: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: "#2d2e4a" },
  dividerText: { color: "#a0aec0", marginHorizontal: 10, fontSize: 13 },
});
