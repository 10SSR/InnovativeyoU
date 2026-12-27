import {
  fsGetHistoryMeta,
  fsGetHistoryPayload,
  fsHardDeleteHistoryItem,
  fsListHistoryMeta,
  fsPatchHistoryMeta,
  fsUpsertHistoryItem,
} from "./firestore-store";
import {
  idbClearScope,
  idbDeleteItem,
  idbGetItem,
  idbGetMeta,
  idbGetPayload,
  idbListItems,
  idbPutItem,
  idbSetMeta,
} from "./idb-store";
import {
  checkHistoryLimit,
  isExpiredDeletedItem,
  sanitizeThumbnail,
  shouldIncomingWin,
  validatePayloadSize,
} from "./limits";
import type {
  HistoryItemMeta,
  HistoryPayloadEnvelope,
  HistorySaveResult,
  HistoryScope,
  HistoryToolId,
} from "./types";

const BROADCAST_CHANNEL_NAME = "iyou_history_sync_v1";

type ChangeListener = (scope: HistoryScope) => void;
const listeners = new Set<ChangeListener>();
let channel: BroadcastChannel | null = null;

function ensureChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!channel) {
    channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.onmessage = (ev) => {
      const scope = (ev.data as { scope?: HistoryScope } | null)?.scope;
      if (scope) {
        listeners.forEach((fn) => fn(scope));
      }
    };
  }
  return channel;
}

export function subscribeHistoryChanges(listener: ChangeListener): () => void {
  listeners.add(listener);
  ensureChannel();
  return () => {
    listeners.delete(listener);
  };
}

function notifyChange(scope: HistoryScope): void {
  listeners.forEach((fn) => fn(scope));
  try {
    ensureChannel()?.postMessage({ scope });
  } catch {
    // non-fatal
  }
}

export function getScopeFromUid(uid: string | null | undefined): HistoryScope {
  return uid ? `user:${uid}` : "guest";
}

function getUidFromScope(scope: HistoryScope): string | null {
  return scope.startsWith("user:") ? scope.slice(5) : null;
}

export function generateHistoryId(prefix = "hi"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function isOnline(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine !== false;
}

/**
 * Loads list metadata for a scope (fast: never downloads payloads).
 * Merges local IndexedDB cache with Firestore (last-write-wins using updatedAt),
 * triggers silent lazy cleanup of items deleted > 30 days ago.
 */
export async function loadHistoryList(
  scope: HistoryScope,
  tool?: HistoryToolId
): Promise<{ items: HistoryItemMeta[]; offlineFallback: boolean }> {
  const localItems = await idbListItems(scope);
  const byId = new Map<string, HistoryItemMeta>();
  for (const item of localItems) {
    if (isExpiredDeletedItem(item)) {
      void idbDeleteItem(scope, item.id);
      continue;
    }
    byId.set(item.id, item);
  }

  const uid = getUidFromScope(scope);
  let offlineFallback = !isOnline();

  if (uid && isOnline()) {
    try {
      const remoteItems = await fsListHistoryMeta(uid);
      for (const remote of remoteItems) {
        if (isExpiredDeletedItem(remote)) {
          void fsHardDeleteHistoryItem(uid, remote.id).catch(() => {});
          void idbDeleteItem(scope, remote.id);
          continue;
        }
        const existing = byId.get(remote.id);
        if (existing?.pendingDelete) {
          continue;
        }
        if (shouldIncomingWin(existing, remote)) {
          byId.set(remote.id, { ...remote, pendingSync: false });
          void idbPutItem(scope, { ...remote, pendingSync: false });
        }
      }
      offlineFallback = false;
    } catch {
      offlineFallback = true;
    }
  }

  const all = Array.from(byId.values()).filter((i) => !i.pendingDelete);
  const filtered = tool ? all.filter((i) => i.tool === tool) : all;
  filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { items: filtered, offlineFallback };
}

export async function saveHistoryItem(params: {
  scope: HistoryScope;
  id?: string;
  tool: HistoryToolId;
  title: string;
  summary: string;
  thumbnail?: string | null;
  schemaVersion: number;
  payload: unknown;
  pinned?: boolean;
  extra?: Record<string, string | number | boolean | null>;
}): Promise<HistorySaveResult> {
  const validation = validatePayloadSize(params.payload);
  if (!validation.ok) {
    return { ok: false, reason: "payload_too_large", message: validation.message };
  }

  const existingAll = await idbListItems(params.scope);
  const id = params.id ?? generateHistoryId(params.tool.slice(0, 2));
  const existing = existingAll.find((i) => i.id === id);

  const limitCheck = checkHistoryLimit({
    items: existingAll.filter((i) => !i.pendingDelete),
    scope: params.scope,
    itemId: id,
  });
  if (!limitCheck.allowed) {
    return {
      ok: false,
      reason: "full",
      message: limitCheck.message,
    };
  }

  const now = new Date().toISOString();
  const uid = getUidFromScope(params.scope);
  const cleanThumb = sanitizeThumbnail(params.thumbnail);

  const item: HistoryItemMeta = {
    id,
    tool: params.tool,
    title: params.title.trim().slice(0, 120) || "Untitled design",
    summary: params.summary.trim().slice(0, 240),
    thumbnail: cleanThumb,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    lastOpenedAt: now,
    pinned: params.pinned ?? existing?.pinned ?? false,
    deletedAt: null,
    schemaVersion: params.schemaVersion,
    payloadRef: uid
      ? `users/${uid}/history/${id}/payload/main`
      : `idb://guest/history/${id}`,
    payloadSizeBytes: validation.bytes,
    pendingSync: Boolean(uid),
    source: "history",
    extra: params.extra,
  };

  const envelope: HistoryPayloadEnvelope = {
    schemaVersion: params.schemaVersion,
    updatedAt: now,
    data: params.payload,
  };

  // Always write locally first so offline saves & fast reloads never lose work
  await idbPutItem(params.scope, item, envelope);
  notifyChange(params.scope);

  if (!uid) {
    return { ok: true, item };
  }

  if (!isOnline()) {
    return { ok: true, item, reason: "offline" };
  }

  try {
    await fsUpsertHistoryItem(uid, item, envelope);
    const synced: HistoryItemMeta = { ...item, pendingSync: false };
    await idbPutItem(params.scope, synced);
    notifyChange(params.scope);
    return { ok: true, item: synced };
  } catch {
    return { ok: true, item, reason: "offline" };
  }
}

export async function openHistoryItemPayload(
  scope: HistoryScope,
  itemId: string
): Promise<{ item: HistoryItemMeta; payload: HistoryPayloadEnvelope } | null> {
  let localItem = await idbGetItem(scope, itemId);
  let localPayload = await idbGetPayload(scope, itemId);
  const uid = getUidFromScope(scope);

  if (uid && isOnline()) {
    try {
      const remoteItem = await fsGetHistoryMeta(uid, itemId);
      if (remoteItem) {
        const shouldLoadRemote =
          !localPayload ||
          !localItem ||
          shouldIncomingWin(localItem, remoteItem);
        if (shouldLoadRemote) {
          const remotePayload = await fsGetHistoryPayload(uid, itemId);
          if (remotePayload) {
            localItem = { ...remoteItem, pendingSync: false };
            localPayload = remotePayload;
            await idbPutItem(scope, localItem, localPayload);
          }
        }
      }
    } catch {
      // fall back silently to local copy
    }
  }

  if (!localItem || !localPayload) return null;

  // Record lastOpenedAt silently
  const openedAt = new Date().toISOString();
  const touched: HistoryItemMeta = { ...localItem, lastOpenedAt: openedAt };
  await idbPutItem(scope, touched);
  if (uid && isOnline()) {
    void fsPatchHistoryMeta(uid, itemId, { lastOpenedAt: openedAt }).catch(() => {});
  }
  notifyChange(scope);

  return { item: touched, payload: localPayload };
}

export async function patchHistoryItemMeta(
  scope: HistoryScope,
  itemId: string,
  patch: Partial<Pick<HistoryItemMeta, "title" | "summary" | "pinned" | "deletedAt">>
): Promise<HistoryItemMeta | null> {
  const existing = await idbGetItem(scope, itemId);
  if (!existing) return null;
  const now = new Date().toISOString();
  const uid = getUidFromScope(scope);
  const updated: HistoryItemMeta = {
    ...existing,
    ...patch,
    updatedAt: now,
    pendingSync: Boolean(uid),
  };
  await idbPutItem(scope, updated);
  notifyChange(scope);

  if (uid && isOnline()) {
    try {
      await fsPatchHistoryMeta(uid, itemId, {
        title: updated.title,
        summary: updated.summary,
        pinned: updated.pinned,
        deletedAt: updated.deletedAt,
        updatedAt: now,
      });
      const synced = { ...updated, pendingSync: false };
      await idbPutItem(scope, synced);
      notifyChange(scope);
      return synced;
    } catch {
      return updated;
    }
  }
  return updated;
}

export async function duplicateHistoryItem(
  scope: HistoryScope,
  itemId: string
): Promise<HistorySaveResult> {
  const opened = await openHistoryItemPayload(scope, itemId);
  if (!opened) {
    return { ok: false, reason: "error", message: "Could not duplicate this item right now." };
  }
  return saveHistoryItem({
    scope,
    tool: opened.item.tool,
    title: `${opened.item.title} (Copy)`.slice(0, 120),
    summary: opened.item.summary,
    thumbnail: opened.item.thumbnail,
    schemaVersion: opened.payload.schemaVersion,
    payload: opened.payload.data,
    pinned: false,
    extra: opened.item.extra,
  });
}

export async function hardDeleteHistoryItem(scope: HistoryScope, itemId: string): Promise<void> {
  const uid = getUidFromScope(scope);
  if (uid) {
    if (isOnline()) {
      try {
        await fsHardDeleteHistoryItem(uid, itemId);
        await idbDeleteItem(scope, itemId);
      } catch {
        const existing = await idbGetItem(scope, itemId);
        if (existing) {
          await idbPutItem(scope, { ...existing, pendingDelete: true, pendingSync: true });
        }
      }
    } else {
      const existing = await idbGetItem(scope, itemId);
      if (existing) {
        await idbPutItem(scope, { ...existing, pendingDelete: true, pendingSync: true });
      }
    }
  } else {
    await idbDeleteItem(scope, itemId);
  }
  notifyChange(scope);
}

/**
 * Retries all pending offline saves/patches/deletes for a signed-in user.
 */
export async function syncPendingHistory(scope: HistoryScope): Promise<{
  syncedCount: number;
  failedCount: number;
}> {
  const uid = getUidFromScope(scope);
  if (!uid || !isOnline()) return { syncedCount: 0, failedCount: 0 };

  const items = await idbListItems(scope);
  let syncedCount = 0;
  let failedCount = 0;

  for (const item of items) {
    if (!item.pendingSync && !item.pendingDelete) continue;
    try {
      if (item.pendingDelete) {
        await fsHardDeleteHistoryItem(uid, item.id);
        await idbDeleteItem(scope, item.id);
      } else {
        const payload = await idbGetPayload(scope, item.id);
        await fsUpsertHistoryItem(uid, item, payload ?? undefined);
        await idbPutItem(scope, { ...item, pendingSync: false });
      }
      syncedCount += 1;
    } catch {
      failedCount += 1;
    }
  }

  if (syncedCount > 0) {
    notifyChange(scope);
  }
  return { syncedCount, failedCount };
}

/**
 * One-time import of guest IndexedDB items into the signed-in account,
 * deduplicated by item ID, then clears the local guest copy.
 */
export async function importGuestHistoryIntoUser(uid: string): Promise<{
  importedCount: number;
  skippedCount: number;
}> {
  if (!uid) return { importedCount: 0, skippedCount: 0 };
  const guestItems = await idbListItems("guest");
  if (guestItems.length === 0) return { importedCount: 0, skippedCount: 0 };

  const userScope: HistoryScope = `user:${uid}`;
  const importedKey = `guest_imported_ids:${uid}`;
  const alreadyImported = new Set<string>(
    (await idbGetMeta<string[]>(importedKey)) ?? []
  );
  const existingUserItems = await idbListItems(userScope);
  const existingUserIds = new Set(existingUserItems.map((i) => i.id));

  let importedCount = 0;
  let skippedCount = 0;

  for (const guestItem of guestItems) {
    if (guestItem.deletedAt || isExpiredDeletedItem(guestItem)) {
      skippedCount += 1;
      continue;
    }
    if (alreadyImported.has(guestItem.id) || existingUserIds.has(guestItem.id)) {
      skippedCount += 1;
      continue;
    }
    const payload = await idbGetPayload("guest", guestItem.id);
    if (!payload) {
      skippedCount += 1;
      continue;
    }
    const res = await saveHistoryItem({
      scope: userScope,
      id: guestItem.id,
      tool: guestItem.tool,
      title: guestItem.title,
      summary: guestItem.summary,
      thumbnail: guestItem.thumbnail,
      schemaVersion: payload.schemaVersion,
      payload: payload.data,
      pinned: guestItem.pinned,
      extra: guestItem.extra,
    });
    if (res.ok) {
      alreadyImported.add(guestItem.id);
      importedCount += 1;
    } else {
      // Stop clearing guest items if account is full so nothing is ever lost
      await idbSetMeta(importedKey, Array.from(alreadyImported));
      return { importedCount, skippedCount };
    }
  }

  await idbSetMeta(importedKey, Array.from(alreadyImported));
  await idbClearScope("guest");
  notifyChange("guest");
  notifyChange(userScope);
  return { importedCount, skippedCount };
}
