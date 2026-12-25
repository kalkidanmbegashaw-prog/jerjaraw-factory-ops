import React, { useEffect, useState } from "react";
import { View, TouchableOpacity, Text, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import LoginScreen from "./src/screens/LoginScreen";
import StockMovementScreen from "./src/screens/StockMovementScreen";
import LogProductionRunScreen from "./src/screens/LogProductionRunScreen";

export default function App() {
  const [role, setRole] = useState<string | null>(null);
  const [tab, setTab] = useState<"stock" | "production">("stock");

  useEffect(() => {
    SecureStore.getItemAsync("user_role").then((saved) => {
      if (saved) setRole(saved);
    });
  }, []);

  async function handleLogout() {
    await SecureStore.deleteItemAsync("access_token");
    await SecureStore.deleteItemAsync("user_role");
    setRole(null);
  }

  return (
    <SafeAreaProvider>
      {!role ? (
        <LoginScreen onAuthenticated={setRole} />
      ) : (
        <View style={{ flex: 1 }}>
          <View style={{ flex: 1 }}>
            {tab === "stock" ? <StockMovementScreen /> : <LogProductionRunScreen />}
          </View>
          <View style={styles.tabBar}>
            <TouchableOpacity
              style={[styles.tabBtn, tab === "stock" && styles.tabActive]}
              onPress={() => setTab("stock")}
            >
              <Text style={[styles.tabText, tab === "stock" && styles.tabTextActive]}>
                Stock In/Out
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, tab === "production" && styles.tabActive]}
              onPress={() => setTab("production")}
            >
              <Text style={[styles.tabText, tab === "production" && styles.tabTextActive]}>
                Log Shift
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
              <Text style={styles.logoutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  tabBar: { flexDirection: "row", backgroundColor: "#fff", borderTopWidth: 1, borderColor: "#e2e8f0", padding: 8, gap: 8 },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: "center", backgroundColor: "#f1f5f9" },
  tabActive: { backgroundColor: "#0f172a" },
  tabText: { fontWeight: "600", color: "#334155", fontSize: 13 },
  tabTextActive: { color: "#fff" },
  logoutBtn: { paddingHorizontal: 12, justifyContent: "center" },
  logoutText: { color: "#dc2626", fontWeight: "600", fontSize: 12 },
});
