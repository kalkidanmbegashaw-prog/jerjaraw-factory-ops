import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from "react-native";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import NetInfo from "@react-native-community/netinfo";
import { CreateMovementSchema } from "@factory-ops/shared/inventory";
import { ScreenShell } from "../components/ScreenShell";
import { enqueueJob, readCache, saveCache } from "../db/outbox";
import { flushOutbox, getOutboxCounts } from "../sync/syncWorker";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

type StockItem = {
  itemId: string;
  sku: string;
  name: string;
  itemType: string;
  unit: string;
  qtyOnHand: number;
  reorderLevel: number;
  isLowStock: boolean;
};

type QuickAction = "purchase_in" | "sale_out" | "scrap_waste";

const ACTIONS: { key: QuickAction; label: string; color: string }[] = [
  { key: "purchase_in", label: "+ Stock In", color: "#15803d" },
  { key: "sale_out", label: "- Stock Out", color: "#1d4ed8" },
  { key: "scrap_waste", label: "Scrap", color: "#b91c1c" },
];

export default function StockMovementScreen() {
  const [items, setItems] = useState<StockItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<StockItem | null>(null);
  const [movementType, setMovementType] = useState<QuickAction>("purchase_in");
  const [quantity, setQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const token = await SecureStore.getItemAsync("access_token");
      const res = await fetch(`${API_URL}/api/v1/inventory/stock`, {
        headers: { Authorization: `Bearer ${token ?? ""}` },
      });
      if (res.ok) {
        const json = await res.json();
        setItems(json.data);
        await saveCache("items", json.data);
      }
    } catch {
      const cached = await readCache<StockItem[]>("items");
      if (cached) setItems(cached);
    } finally {
      const counts = await getOutboxCounts();
      setPendingCount(counts.pending);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const unsub = NetInfo.addEventListener(async (state) => {
      if (state.isConnected) {
        const res = await flushOutbox();
        setPendingCount(res.pending);
        if (res.synced > 0) loadData();
      }
    });
    return () => unsub();
  }, [loadData]);

  async function handleSubmit() {
    if (!selectedItem) {
      Alert.alert("Select an item", "Tap a material or product from the list first.");
      return;
    }

    const parsed = CreateMovementSchema.safeParse({
      clientRequestId: Crypto.randomUUID(),
      itemId: selectedItem.itemId,
      movementType,
      quantity: Number(quantity),
      notes: notes.trim() || undefined,
    });

    if (!parsed.success) {
      Alert.alert("Invalid input", parsed.error.issues[0]?.message ?? "Check quantity.");
      return;
    }

    setSubmitting(true);
    try {
      await enqueueJob(parsed.data.clientRequestId, "/api/v1/inventory/movements", parsed.data);
      const res = await flushOutbox();
      setPendingCount(res.pending);
      setQuantity("");
      setNotes("");

      if (res.synced > 0) {
        Alert.alert("Saved", `${selectedItem.name} updated.`);
        await loadData();
      } else {
        Alert.alert("Saved Offline", "Queued locally and will sync when connection returns.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenShell>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Quick Stock Entry</Text>
          {pendingCount > 0 && (
            <TouchableOpacity
              style={styles.badge}
              onPress={async () => {
                const res = await flushOutbox();
                setPendingCount(res.pending);
                if (res.synced > 0) loadData();
              }}
            >
              <Text style={styles.badgeText}>{pendingCount} pending sync</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.toggleRow}>
          {ACTIONS.map((action) => {
            const active = movementType === action.key;
            return (
              <TouchableOpacity
                key={action.key}
                style={[
                  styles.toggleBtn,
                  active && { backgroundColor: action.color, borderColor: action.color },
                ]}
                onPress={() => setMovementType(action.key)}
              >
                <Text style={[styles.toggleText, active && { color: "#fff" }]}>
                  {action.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginVertical: 24 }} />
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.itemId}
            style={styles.list}
            ListEmptyComponent={
              <Text style={styles.emptyText}>No items found. Add items on the server first.</Text>
            }
            renderItem={({ item }) => {
              const isSelected = selectedItem?.itemId === item.itemId;
              return (
                <TouchableOpacity
                  style={[styles.itemCard, isSelected && styles.itemCardSelected]}
                  onPress={() => setSelectedItem(item)}
                >
                  <View>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemSku}>{item.sku}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.itemQty}>
                      {item.qtyOnHand} {item.unit}
                    </Text>
                    {item.isLowStock && <Text style={styles.lowStock}>LOW STOCK</Text>}
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        )}

        <View style={styles.form}>
          <Text style={styles.label}>
            Quantity {selectedItem ? `(${selectedItem.unit})` : ""}
          </Text>
          <TextInput
            style={styles.input}
            keyboardType="decimal-pad"
            placeholder="0.00"
            value={quantity}
            onChangeText={setQuantity}
          />
          <TextInput
            style={styles.input}
            placeholder="Optional note"
            value={notes}
            onChangeText={setNotes}
          />
          <TouchableOpacity
            style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
            disabled={submitting}
            onPress={handleSubmit}
          >
            <Text style={styles.submitText}>
              {submitting ? "Saving..." : "Record Movement"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  title: { fontSize: 22, fontWeight: "700", color: "#0f172a" },
  badge: { backgroundColor: "#fef3c7", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeText: { color: "#92400e", fontSize: 12, fontWeight: "600" },
  toggleRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  toggleBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: "#cbd5e1", alignItems: "center", backgroundColor: "#fff" },
  toggleText: { fontWeight: "600", color: "#334155" },
  list: { flex: 1, marginBottom: 12 },
  itemCard: { flexDirection: "row", justifyContent: "space-between", padding: 14, backgroundColor: "#fff", borderRadius: 8, borderWidth: 1, borderColor: "#e2e8f0", marginBottom: 8 },
  itemCardSelected: { borderColor: "#2563eb", backgroundColor: "#eff6ff" },
  itemName: { fontSize: 16, fontWeight: "600", color: "#0f172a" },
  itemSku: { fontSize: 12, color: "#64748b", marginTop: 2 },
  itemQty: { fontSize: 15, fontWeight: "700", color: "#0f172a" },
  lowStock: { fontSize: 10, fontWeight: "700", color: "#dc2626", marginTop: 2 },
  form: { backgroundColor: "#fff", padding: 14, borderRadius: 10, borderWidth: 1, borderColor: "#e2e8f0" },
  label: { fontSize: 13, fontWeight: "600", color: "#334155", marginBottom: 6 },
  input: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, padding: 12, fontSize: 16, marginBottom: 10, backgroundColor: "#fff" },
  submitBtn: { backgroundColor: "#0f172a", paddingVertical: 14, borderRadius: 8, alignItems: "center" },
  submitText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  emptyText: { textAlign: "center", color: "#64748b", padding: 24 },
});
