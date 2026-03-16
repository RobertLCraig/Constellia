import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, Alert, ScrollView, Switch } from "react-native";
import { router } from "expo-router";
import { api, setAccessToken, type ApiResponse } from "../../src/lib/api";
import { connectWs } from "../../src/lib/ws";

interface RegisterData {
  user: { id: string; username: string };
  access_token: string;
}

export default function RegisterScreen() {
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (!consent) { Alert.alert("Privacy Policy", "You must accept the privacy policy to create an account."); return; }
    setLoading(true);
    try {
      const res = await api().post<ApiResponse<RegisterData>>("/api/v1/auth/register", { email: email.trim(), username: username.trim(), password, consent });
      await setAccessToken(res.data.access_token);
      connectWs();
      router.replace("/(app)");
    } catch (e: unknown) {
      const msg = (e as { error?: { message?: string } })?.error?.message ?? "Registration failed.";
      Alert.alert("Registration Failed", msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
      <Text style={s.title} accessibilityRole="header">Create Account</Text>
      <Text style={s.label} nativeID="r-email">Email</Text>
      <TextInput style={s.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} accessibilityLabelledBy="r-email" />
      <Text style={s.label} nativeID="r-user">Username</Text>
      <TextInput style={s.input} value={username} onChangeText={setUsername} autoCapitalize="none" accessibilityLabelledBy="r-user" />
      <Text style={s.label} nativeID="r-pass">Password</Text>
      <TextInput style={s.input} value={password} onChangeText={setPassword} secureTextEntry accessibilityLabelledBy="r-pass" returnKeyType="go" onSubmitEditing={() => void handleRegister()} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 20 }}>
        <Switch
          value={consent}
          onValueChange={setConsent}
          trackColor={{ true: "#7c6af7" }}
          accessibilityLabel="Accept privacy policy"
          accessibilityRole="checkbox"
        />
        <Text style={{ color: "#a0aec0", fontSize: 14, flex: 1 }}>I accept the Privacy Policy</Text>
      </View>
      <Pressable style={({ pressed }) => [s.btn, pressed && s.btnP]} onPress={() => void handleRegister()} disabled={loading} accessibilityRole="button">
        <Text style={s.btnT}>{loading ? "Creating account…" : "Register"}</Text>
      </Pressable>
      <Pressable onPress={() => router.back()} accessibilityRole="link" style={{ marginTop: 16, alignItems: "center" }}>
        <Text style={{ color: "#7c6af7", fontWeight: "600" }}>Already have an account? Sign in</Text>
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, justifyContent: "center", backgroundColor: "#1a1b26" },
  title: { fontSize: 22, fontWeight: "700", color: "#e2e8f0", marginBottom: 20 },
  label: { fontSize: 14, fontWeight: "600", color: "#a0aec0", marginBottom: 6 },
  input: { backgroundColor: "#13141f", borderRadius: 8, borderWidth: 1, borderColor: "#2d2e4a", padding: 12, color: "#e2e8f0", fontSize: 15, marginBottom: 14 },
  btn: { backgroundColor: "#7c6af7", borderRadius: 8, padding: 14, alignItems: "center" },
  btnP: { opacity: 0.8 },
  btnT: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
