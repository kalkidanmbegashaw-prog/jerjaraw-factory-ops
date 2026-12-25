import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from "react-native";
import * as SecureStore from "expo-secure-store";
import { LoginSchema } from "@factory-ops/shared/auth";
import { ScreenShell } from "../components/ScreenShell";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export default function LoginScreen({
  onAuthenticated,
}: {
  onAuthenticated: (role: string) => void;
}) {
  const [phone, setPhone] = useState("+251911000001");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    const parsed = LoginSchema.safeParse({ phone, pin });
    if (!parsed.success) {
      Alert.alert("Invalid Input", "Enter a valid phone number and PIN.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const json = await res.json();
      if (!res.ok) {
        Alert.alert("Login Failed", json.error ?? "Check your phone and PIN.");
        return;
      }

      await SecureStore.setItemAsync("access_token", json.data.accessToken);
      await SecureStore.setItemAsync("user_role", json.data.user.role);
      onAuthenticated(json.data.user.role);
    } catch {
      Alert.alert("Network Error", "Cannot reach the factory server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScreenShell>
      <View style={styles.container}>
        <Text style={styles.brand}>FactoryOps</Text>
        <Text style={styles.subtitle}>Sign in with your staff phone & PIN</Text>

        <Text style={styles.label}>Phone Number</Text>
        <TextInput
          style={styles.input}
          keyboardType="phone-pad"
          placeholder="+251 9..."
          autoCapitalize="none"
          value={phone}
          onChangeText={setPhone}
        />

        <Text style={styles.label}>PIN</Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          keyboardType="number-pad"
          placeholder="••••••"
          value={pin}
          onChangeText={setPin}
        />

        <TouchableOpacity
          style={[styles.btn, loading && { opacity: 0.6 }]}
          disabled={loading}
          onPress={handleLogin}
        >
          <Text style={styles.btnText}>{loading ? "Signing in..." : "Sign In"}</Text>
        </TouchableOpacity>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24 },
  brand: { fontSize: 28, fontWeight: "800", color: "#0f172a", marginBottom: 4 },
  subtitle: { fontSize: 14, color: "#64748b", marginBottom: 28 },
  label: { fontSize: 13, fontWeight: "600", color: "#334155", marginBottom: 6 },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, padding: 14, fontSize: 16, marginBottom: 16 },
  btn: { backgroundColor: "#0f172a", paddingVertical: 15, borderRadius: 8, alignItems: "center", marginTop: 8 },
  btnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});
