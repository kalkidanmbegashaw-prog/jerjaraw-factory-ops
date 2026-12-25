import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  StyleSheet,
} from "react-native";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { CreateProductionRunSchema } from "@factory-ops/shared/production";
import { ScreenShell } from "../components/ScreenShell";
import { enqueueJob, readCache, saveCache } from "../db/outbox";
import { flushOutbox } from "../sync/syncWorker";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

type BomLine = {
  rawItemId: string;
  rawItemName: string;
  rawItemUnit: string;
  requiredQty: number;
};

type Bom = {
  id: string;
  finishedItemName: string;
  finishedItemUnit: string;
  batchOutputQty: number;
  lines: BomLine[];
};

export default function LogProductionRunScreen() {
  const [boms, setBoms] = useState<Bom[]>([]);
  const [selectedBom, setSelectedBom] = useState<Bom | null>(null);
  const [shiftName, setShiftName] = useState("Day Shift");
  const [machineOrLine, setMachineOrLine] = useState("");
  const [targetQty, setTargetQty] = useState("");
  const [actualGoodQty, setActualGoodQty] = useState("");
  const [scrapQty, setScrapQty] = useState("0");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function loadBoms() {
      try {
        const token = await SecureStore.getItemAsync("access_token");
        const res = await fetch(`${API_URL}/api/v1/production/boms`, {
          headers: { Authorization: `Bearer ${token ?? ""}` },
        });
        if (res.ok) {
          const json = await res.json();
          setBoms(json.data);
          if (json.data.length > 0) setSelectedBom(json.data[0]);
          await saveCache("boms", json.data);
        }
      } catch {
        const cached = await readCache<Bom[]>("boms");
        if (cached) {
          setBoms(cached);
          if (cached.length > 0) setSelectedBom(cached[0]);
        }
      }
    }
    loadBoms();
  }, []);

  const totalProcessed = (Number(actualGoodQty) || 0) + (Number(scrapQty) || 0);
  const multiplier = selectedBom ? totalProcessed / selectedBom.batchOutputQty : 0;

  async function handleSubmit() {
    if (!selectedBom) return;

    const parsed = CreateProductionRunSchema.safeParse({
      clientRequestId: Crypto.randomUUID(),
      bomId: selectedBom.id,
      shiftName,
      machineOrLine: machineOrLine.trim() || undefined,
      targetQty: Number(targetQty),
      actualGoodQty: Number(actualGoodQty),
      scrapQty: Number(scrapQty || 0),
    });

    if (!parsed.success) {
      Alert.alert("Check fields", parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    setSubmitting(true);
    try {
      await enqueueJob(parsed.data.clientRequestId, "/api/v1/production/runs", parsed.data);
      const res = await flushOutbox();
      setActualGoodQty("");
      setScrapQty("0");
      if (res.synced > 0) {
        Alert.alert("Run Logged", "Raw materials deducted and finished goods added.");
      } else {
        Alert.alert("Saved Offline", "Production run queued and will sync automatically.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Log Shift Production</Text>

        <Text style={styles.label}>Product Recipe (BOM)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
          {boms.map((bom) => (
            <TouchableOpacity
              key={bom.id}
              style={[styles.chip, selectedBom?.id === bom.id && styles.chipActive]}
              onPress={() => setSelectedBom(bom)}
            >
              <Text style={[styles.chipText, selectedBom?.id === bom.id && { color: "#fff" }]}>
                {bom.finishedItemName}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Shift</Text>
            <TextInput style={styles.input} value={shiftName} onChangeText={setShiftName} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Machine / Line</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., Press #2"
              value={machineOrLine}
              onChangeText={setMachineOrLine}
            />
          </View>
        </View>

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Target ({selectedBom?.finishedItemUnit ?? ""})</Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              value={targetQty}
              onChangeText={setTargetQty}
              placeholder="500"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Good Output</Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              value={actualGoodQty}
              onChangeText={setActualGoodQty}
              placeholder="480"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Scrap</Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              value={scrapQty}
              onChangeText={setScrapQty}
              placeholder="10"
            />
          </View>
        </View>

        {selectedBom && totalProcessed > 0 && (
          <View style={styles.previewBox}>
            <Text style={styles.previewTitle}>Auto Raw Material Deduction</Text>
            {selectedBom.lines.map((line) => (
              <View key={line.rawItemId} style={styles.previewRow}>
                <Text style={styles.previewItem}>{line.rawItemName}</Text>
                <Text style={styles.previewQty}>
                  -{(line.requiredQty * multiplier).toFixed(2)} {line.rawItemUnit}
                </Text>
              </View>
            ))}
          </View>
        )}

        <TouchableOpacity
          style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
          disabled={submitting}
          onPress={handleSubmit}
        >
          <Text style={styles.submitText}>
            {submitting ? "Logging Run..." : "Submit Production Run"}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16 },
  title: { fontSize: 22, fontWeight: "700", color: "#0f172a", marginBottom: 16 },
  label: { fontSize: 12, fontWeight: "600", color: "#475569", marginBottom: 4 },
  chipRow: { flexDirection: "row", marginBottom: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, backgroundColor: "#e2e8f0", marginRight: 8 },
  chipActive: { backgroundColor: "#0f172a" },
  chipText: { fontWeight: "600", color: "#334155" },
  row: { flexDirection: "row", gap: 8, marginBottom: 12 },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, padding: 12, fontSize: 15 },
  previewBox: { backgroundColor: "#fffbeb", borderWidth: 1, borderColor: "#fde68a", borderRadius: 8, padding: 12, marginBottom: 16 },
  previewTitle: { fontSize: 13, fontWeight: "700", color: "#92400e", marginBottom: 8 },
  previewRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  previewItem: { fontSize: 14, color: "#1e293b" },
  previewQty: { fontSize: 14, fontWeight: "700", color: "#b91c1c" },
  submitBtn: { backgroundColor: "#15803d", paddingVertical: 15, borderRadius: 8, alignItems: "center" },
  submitText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});
