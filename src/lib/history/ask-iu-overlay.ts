import { idbGetMeta, idbSetMeta } from "./idb-store";
import { HISTORY_RETENTION_MS, type HistoryScope } from "./types";

export interface AskIuOverlayEntry {
  pinned?: boolean;
  deletedAt?: string | null;
  titleOverride?: string;
  updatedAt?: string;
}

export type AskIuOverlayMap = Record<string, AskIuOverlayEntry>;

function overlayKey(scope: HistoryScope): string {
  return `ask_iu_overlay:${scope}`;
}

export async function getAskIuOverlay(scope: HistoryScope): Promise<AskIuOverlayMap> {
  const raw = (await idbGetMeta<AskIuOverlayMap>(overlayKey(scope))) ?? {};
  const cleaned: AskIuOverlayMap = {};
  const now = Date.now();
  let changed = false;
  for (const [id, entry] of Object.entries(raw)) {
    if (entry.deletedAt && now - Date.parse(entry.deletedAt) >= HISTORY_RETENTION_MS) {
      changed = true;
      continue;
    }
    cleaned[id] = entry;
  }
  if (changed) {
    await idbSetMeta(overlayKey(scope), cleaned);
  }
  return cleaned;
}

export async function patchAskIuOverlay(
  scope: HistoryScope,
  id: string,
  patch: AskIuOverlayEntry
): Promise<AskIuOverlayMap> {
  const current = await getAskIuOverlay(scope);
  const next: AskIuOverlayMap = {
    ...current,
    [id]: {
      ...current[id],
      ...patch,
      updatedAt: new Date().toISOString(),
    },
  };
  await idbSetMeta(overlayKey(scope), next);
  return next;
}

export async function removeAskIuOverlay(scope: HistoryScope, id: string): Promise<void> {
  const current = await getAskIuOverlay(scope);
  if (!(id in current)) return;
  const next = { ...current };
  delete next[id];
  await idbSetMeta(overlayKey(scope), next);
}
