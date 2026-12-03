"use client";

import type MiniSearch from "minisearch";
import {
  createSearchEngine,
  getOrBuildVocabulary,
  type SearchIndexItem,
  type SearchIndexPayload,
} from "./engine";
import type { SearchVocabulary } from "./typo";

const DB_NAME = "iyou-search-cache";
const STORE_NAME = "index";
const CACHE_KEY = "catalogue-v2";

interface ClientIndexState {
  payload: SearchIndexPayload;
  engine: MiniSearch<SearchIndexItem>;
  vocabulary: SearchVocabulary;
  loadedAt: number;
}

let memoryState: ClientIndexState | null = null;
let inflightPromise: Promise<ClientIndexState> | null = null;

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readFromIdb(): Promise<SearchIndexPayload | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(CACHE_KEY);
      req.onsuccess = () => resolve((req.result as SearchIndexPayload) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeToIdb(payload: SearchIndexPayload): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(payload, CACHE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getCachedSearchState(): ClientIndexState | null {
  return memoryState;
}

export function invalidateClientSearchCache(): void {
  memoryState = null;
}

export async function loadSearchIndex(): Promise<ClientIndexState> {
  if (memoryState && Date.now() - memoryState.loadedAt < 1000 * 60 * 3) {
    return memoryState;
  }
  if (inflightPromise) return inflightPromise;

  inflightPromise = (async () => {
    try {
      // 1. Try IndexedDB first for instant hydration
      const idbPayload = await readFromIdb();
      if (idbPayload && idbPayload.items.length > 0 && !memoryState) {
        memoryState = {
          payload: idbPayload,
          engine: createSearchEngine(idbPayload.items),
          vocabulary: getOrBuildVocabulary(idbPayload.items, idbPayload.categories, idbPayload.synonyms),
          loadedAt: Date.now() - 1000 * 60 * 2, // check version in background
        };
        // Background version check
        fetch("/api/search/index?versionOnly=1")
          .then((r) => (r.ok ? r.json() : null))
          .then((v: { version?: string } | null) => {
            if (v?.version && v.version !== idbPayload.version) {
              return fetch("/api/search/index").then((r) => (r.ok ? r.json() : null));
            }
            return null;
          })
          .then((fresh: SearchIndexPayload | null) => {
            if (fresh && Array.isArray(fresh.items)) {
              memoryState = {
                payload: fresh,
                engine: createSearchEngine(fresh.items),
                vocabulary: getOrBuildVocabulary(fresh.items, fresh.categories, fresh.synonyms),
                loadedAt: Date.now(),
              };
              void writeToIdb(fresh);
            }
          })
          .catch(() => {
            // ignore background refresh failures
          });
        return memoryState;
      }

      // 2. Fetch fresh index from /api/search/index
      const res = await fetch("/api/search/index");
      if (!res.ok) throw new Error("Failed to load search index");
      const payload = (await res.json()) as SearchIndexPayload;
      const state: ClientIndexState = {
        payload,
        engine: createSearchEngine(payload.items),
        vocabulary: getOrBuildVocabulary(payload.items, payload.categories, payload.synonyms),
        loadedAt: Date.now(),
      };
      memoryState = state;
      void writeToIdb(payload);
      return state;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}

export function preloadSearchIndexOnIdle(): void {
  if (typeof window === "undefined") return;
  if (memoryState) return;
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(() => {
      void loadSearchIndex().catch(() => {});
    });
  } else {
    setTimeout(() => {
      void loadSearchIndex().catch(() => {});
    }, 1200);
  }
}
