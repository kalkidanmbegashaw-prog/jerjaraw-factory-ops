import NetInfo from "@react-native-community/netinfo";
import * as SecureStore from "expo-secure-store";
import { getMobileDb } from "../db/outbox";

const API_URL = process.env.EXPO_PUBLIC_API_URL;
let isFlushing = false;

export async function flushOutbox(): Promise<{
  synced: number;
  pending: number;
  failed: number;
}> {
  if (isFlushing) return getOutboxCounts();
  const net = await NetInfo.fetch();
  if (!net.isConnected) return getOutboxCounts();

  isFlushing = true;
  let synced = 0;

  try {
    const db = await getMobileDb();
    const token = await SecureStore.getItemAsync("access_token");
    const jobs = await db.getAllAsync<{
      id: string;
      endpoint: string;
      payload: string;
    }>(
      `SELECT id, endpoint, payload FROM sync_outbox
       WHERE status = 'pending'
       ORDER BY created_at ASC`
    );

    for (const job of jobs) {
      try {
        const res = await fetch(`${API_URL}${job.endpoint}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token ?? ""}`,
          },
          body: job.payload,
        });

        if (res.status === 200 || res.status === 201) {
          await db.runAsync(`DELETE FROM sync_outbox WHERE id = ?`, job.id);
          synced += 1;
        } else if (res.status === 401) {
          break;
        } else if (res.status >= 400 && res.status < 500) {
          const errBody = await res.text();
          await db.runAsync(
            `UPDATE sync_outbox
             SET status = 'failed', attempts = attempts + 1, last_error = ?
             WHERE id = ?`,
            `HTTP ${res.status}: ${errBody.slice(0, 200)}`,
            job.id
          );
        } else {
          await db.runAsync(
            `UPDATE sync_outbox SET attempts = attempts + 1 WHERE id = ?`,
            job.id
          );
          break;
        }
      } catch {
        break;
      }
    }
  } finally {
    isFlushing = false;
  }

  const counts = await getOutboxCounts();
  return { ...counts, synced };
}

export async function getOutboxCounts() {
  const db = await getMobileDb();
  const rows = await db.getAllAsync<{ status: string; count: number }>(
    `SELECT status, COUNT(*) as count FROM sync_outbox GROUP BY status`
  );
  const map = Object.fromEntries(rows.map((r) => [r.status, r.count]));
  return { synced: 0, pending: map.pending ?? 0, failed: map.failed ?? 0 };
}
