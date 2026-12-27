import type {
  HistoryItemMeta,
  HistoryPayloadEnvelope,
  HistoryScope,
  HistoryToolId,
} from "./types";

const DB_NAME = "iyou_history_v1";
const DB_VERSION = 1;
const STORE_ITEMS = "items";
const STORE_PAYLOADS = "payloads";
const STORE_META = "meta";

interface StoredItemRecord {
  key: string;
  scope: HistoryScope;
  item: HistoryItemMeta;
}

interface StoredPayloadRecord {
  key: string;
  scope: HistoryScope;
  id: string;
  payload: HistoryPayloadEnvelope;
}

interface StoredMetaRecord {
  key: string;
  value: unknown;
}

function makeKey(scope: HistoryScope, id: string): string {
  return `${scope}::${id}`;
}

// In-memory fallback for SSR / environments without IndexedDB
const memItems = new Map<string, StoredItemRecord>();
const memPayloads = new Map<string, StoredPayloadRecord>();
const memMeta = new Map<string, unknown>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function hasIndexedDb(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openHistoryDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_ITEMS)) {
          const store = db.createObjectStore(STORE_ITEMS, { keyPath: "key" });
          store.createIndex("scope", "scope", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_PAYLOADS)) {
          const store = db.createObjectStore(STORE_PAYLOADS, { keyPath: "key" });
          store.createIndex("scope", "scope", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function idbListItems(
  scope: HistoryScope,
  tool?: HistoryToolId
): Promise<HistoryItemMeta[]> {
  const db = await openHistoryDb();
  let rows: StoredItemRecord[] = [];
  if (!db) {
    rows = Array.from(memItems.values()).filter((r) => r.scope === scope);
  } else {
    rows = await new Promise<StoredItemRecord[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_ITEMS, "readonly");
        const idx = tx.objectStore(STORE_ITEMS).index("scope");
        const req = idx.getAll(scope);
        req.onsuccess = () => resolve((req.result as StoredItemRecord[]) ?? []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }
  const items = rows.map((r) => r.item);
  return tool ? items.filter((i) => i.tool === tool) : items;
}

export async function idbGetItem(
  scope: HistoryScope,
  id: string
): Promise<HistoryItemMeta | null> {
  const key = makeKey(scope, id);
  const db = await openHistoryDb();
  if (!db) {
    return memItems.get(key)?.item ?? null;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_ITEMS, "readonly");
      const req = tx.objectStore(STORE_ITEMS).get(key);
      req.onsuccess = () => {
        const rec = req.result as StoredItemRecord | undefined;
        resolve(rec?.item ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbGetPayload(
  scope: HistoryScope,
  id: string
): Promise<HistoryPayloadEnvelope | null> {
  const key = makeKey(scope, id);
  const db = await openHistoryDb();
  if (!db) {
    return memPayloads.get(key)?.payload ?? null;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PAYLOADS, "readonly");
      const req = tx.objectStore(STORE_PAYLOADS).get(key);
      req.onsuccess = () => {
        const rec = req.result as StoredPayloadRecord | undefined;
        resolve(rec?.payload ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbPutItem(
  scope: HistoryScope,
  item: HistoryItemMeta,
  payload?: HistoryPayloadEnvelope
): Promise<void> {
  const key = makeKey(scope, item.id);
  const itemRec: StoredItemRecord = { key, scope, item };
  const db = await openHistoryDb();
  if (!db) {
    memItems.set(key, itemRec);
    if (payload) {
      memPayloads.set(key, { key, scope, id: item.id, payload });
    }
    return;
  }
  return new Promise((resolve) => {
    try {
      const stores = payload ? [STORE_ITEMS, STORE_PAYLOADS] : [STORE_ITEMS];
      const tx = db.transaction(stores, "readwrite");
      tx.objectStore(STORE_ITEMS).put(itemRec);
      if (payload) {
        tx.objectStore(STORE_PAYLOADS).put({ key, scope, id: item.id, payload });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbDeleteItem(scope: HistoryScope, id: string): Promise<void> {
  const key = makeKey(scope, id);
  const db = await openHistoryDb();
  if (!db) {
    memItems.delete(key);
    memPayloads.delete(key);
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_ITEMS, STORE_PAYLOADS], "readwrite");
      tx.objectStore(STORE_ITEMS).delete(key);
      tx.objectStore(STORE_PAYLOADS).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbClearScope(scope: HistoryScope): Promise<void> {
  const items = await idbListItems(scope);
  for (const item of items) {
    await idbDeleteItem(scope, item.id);
  }
}

export async function idbGetMeta<T = unknown>(key: string): Promise<T | null> {
  const db = await openHistoryDb();
  if (!db) {
    return (memMeta.get(key) as T | undefined) ?? null;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, "readonly");
      const req = tx.objectStore(STORE_META).get(key);
      req.onsuccess = () => {
        const rec = req.result as StoredMetaRecord | undefined;
        resolve((rec?.value as T | undefined) ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbSetMeta(key: string, value: unknown): Promise<void> {
  const db = await openHistoryDb();
  if (!db) {
    memMeta.set(key, value);
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, "readwrite");
      tx.objectStore(STORE_META).put({ key, value } satisfies StoredMetaRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Testing helper to clear in-memory fallback store */
export function __resetMemoryHistoryStore(): void {
  memItems.clear();
  memPayloads.clear();
  memMeta.clear();
}
