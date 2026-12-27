import {
  HISTORY_FULL_MESSAGE,
  HISTORY_GUEST_FULL_MESSAGE,
  HISTORY_MAX_ITEMS_GUEST,
  HISTORY_MAX_ITEMS_USER,
  HISTORY_MAX_PAYLOAD_BYTES,
  HISTORY_MAX_THUMBNAIL_BYTES,
  HISTORY_PAYLOAD_TOO_LARGE_MESSAGE,
  HISTORY_RETENTION_MS,
  type HistoryItemMeta,
  type HistoryScope,
} from "./types";

const encoder = new TextEncoder();

export function utf8ByteLength(value: string): number {
  return encoder.encode(value).byteLength;
}

export function getMaxItemsForScope(scope: HistoryScope): number {
  return scope === "guest" ? HISTORY_MAX_ITEMS_GUEST : HISTORY_MAX_ITEMS_USER;
}

export function getFullMessageForScope(scope: HistoryScope): string {
  return scope === "guest" ? HISTORY_GUEST_FULL_MESSAGE : HISTORY_FULL_MESSAGE;
}

export function countActiveItems(items: HistoryItemMeta[]): number {
  let count = 0;
  for (const item of items) {
    if (!item.deletedAt) count += 1;
  }
  return count;
}

export function checkHistoryLimit(params: {
  items: HistoryItemMeta[];
  scope: HistoryScope;
  itemId: string;
}): { allowed: boolean; count: number; max: number; message?: string } {
  const max = getMaxItemsForScope(params.scope);
  const existing = params.items.find((i) => i.id === params.itemId && !i.deletedAt);
  const count = countActiveItems(params.items);
  if (existing) {
    return { allowed: true, count, max };
  }
  if (count >= max) {
    return {
      allowed: false,
      count,
      max,
      message: getFullMessageForScope(params.scope),
    };
  }
  return { allowed: true, count, max };
}

export function sanitizeThumbnail(thumbnail: string | null | undefined): string | null {
  if (!thumbnail || typeof thumbnail !== "string") return null;
  const trimmed = thumbnail.trim();
  if (!trimmed) return null;
  // Allow only small data URLs (image/*) or relative/storage paths
  const isAllowed =
    trimmed.startsWith("data:image/svg+xml") ||
    trimmed.startsWith("data:image/png") ||
    trimmed.startsWith("data:image/webp") ||
    trimmed.startsWith("data:image/jpeg") ||
    trimmed.startsWith("history/");
  if (!isAllowed) return null;
  if (utf8ByteLength(trimmed) > HISTORY_MAX_THUMBNAIL_BYTES) {
    return null;
  }
  return trimmed;
}

export function validatePayloadSize(payload: unknown): {
  ok: boolean;
  bytes: number;
  json: string;
  message?: string;
} {
  let json = "null";
  try {
    json = JSON.stringify(payload ?? null);
  } catch {
    return {
      ok: false,
      bytes: 0,
      json: "null",
      message: "This design could not be prepared for saving.",
    };
  }
  const bytes = utf8ByteLength(json);
  if (bytes > HISTORY_MAX_PAYLOAD_BYTES) {
    return {
      ok: false,
      bytes,
      json,
      message: HISTORY_PAYLOAD_TOO_LARGE_MESSAGE,
    };
  }
  return { ok: true, bytes, json };
}

export function isExpiredDeletedItem(item: HistoryItemMeta, nowMs = Date.now()): boolean {
  if (!item.deletedAt) return false;
  const deletedMs = Date.parse(item.deletedAt);
  if (!Number.isFinite(deletedMs)) return false;
  return nowMs - deletedMs >= HISTORY_RETENTION_MS;
}

/**
 * Multi-tab / multi-device last-write-wins merge rule.
 * Returns true if `incoming` should replace `existing`.
 */
export function shouldIncomingWin(existing: HistoryItemMeta | undefined, incoming: HistoryItemMeta): boolean {
  if (!existing) return true;
  const existingMs = Date.parse(existing.updatedAt);
  const incomingMs = Date.parse(incoming.updatedAt);
  if (!Number.isFinite(existingMs)) return true;
  if (!Number.isFinite(incomingMs)) return false;
  return incomingMs >= existingMs;
}
