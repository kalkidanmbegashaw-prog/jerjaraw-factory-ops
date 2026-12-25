import * as SQLite from "expo-sqlite";

export type OutboxEndpoint =
  | "/api/v1/inventory/movements"
  | "/api/v1/production/runs";

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getMobileDb() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync("factory_ops_mobile.db");
  }
  const db = await dbPromise;
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS sync_outbox (
      id TEXT PRIMARY KEY NOT NULL,
      endpoint TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cached_catalog (
      cache_key TEXT PRIMARY KEY NOT NULL,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  return db;
}

export async function enqueueJob(
  id: string,
  endpoint: OutboxEndpoint,
  payload: unknown
) {
  const db = await getMobileDb();
  await db.runAsync(
    `INSERT OR IGNORE INTO sync_outbox (id, endpoint, payload, status, attempts, created_at)
     VALUES (?, ?, ?, 'pending', 0, ?)`,
    id,
    endpoint,
    JSON.stringify(payload),
    new Date().toISOString()
  );
}

export async function saveCache(key: "items" | "boms", data: unknown) {
  const db = await getMobileDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO cached_catalog (cache_key, data, updated_at)
     VALUES (?, ?, ?)`,
    key,
    JSON.stringify(data),
    new Date().toISOString()
  );
}

export async function readCache<T>(key: "items" | "boms"): Promise<T | null> {
  const db = await getMobileDb();
  const row = await db.getFirstAsync<{ data: string }>(
    `SELECT data FROM cached_catalog WHERE cache_key = ?`,
    key
  );
  return row ? (JSON.parse(row.data) as T) : null;
}
