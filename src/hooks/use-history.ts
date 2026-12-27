"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  duplicateHistoryItem,
  getScopeFromUid,
  hardDeleteHistoryItem,
  importGuestHistoryIntoUser,
  loadHistoryList,
  openHistoryItemPayload,
  patchHistoryItemMeta,
  saveHistoryItem,
  subscribeHistoryChanges,
  syncPendingHistory,
} from "@/lib/history/sync";
import { countActiveItems, getFullMessageForScope, getMaxItemsForScope } from "@/lib/history/limits";
import {
  HISTORY_AUTOSAVE_DEBOUNCE_MS,
  type HistoryItemMeta,
  type HistorySaveResult,
  type HistorySaveStatus,
  type HistoryScope,
  type HistoryToolId,
} from "@/lib/history/types";
import {
  getAskIuOverlay,
  patchAskIuOverlay,
  removeAskIuOverlay,
} from "@/lib/history/ask-iu-overlay";

export interface UseHistoryOptions {
  /** Filter to one tool, or omit for cross-tool /history view. */
  tool?: HistoryToolId | "all";
  /** For Ask IU, fetches live items from existing /api/ai/conversations without duplicating messages. */
  includeExternalAskIu?: boolean;
  /** For PDF guides, fetches existing users/{uid}/guides summaries. */
  includeExternalGuides?: boolean;
  /** Optional auth override for unit/e2e tests. */
  scopeOverride?: HistoryScope;
}

export interface SaveInput {
  id?: string;
  tool?: HistoryToolId;
  title: string;
  summary: string;
  thumbnail?: string | null;
  schemaVersion: number;
  payload: unknown;
  pinned?: boolean;
  extra?: Record<string, string | number | boolean | null>;
}

interface ApiConversationRow {
  id: string;
  title: string;
  updatedAt: string;
  createdAt?: string;
  messageCount: number;
}

interface ApiGuideRow {
  id: string;
  guideId?: string;
  title: string;
  difficulty?: string;
  estimatedTime?: string;
  createdAt: string;
  warnings?: string[];
}

export function useHistory(options: UseHistoryOptions = {}) {
  const { tool = "all", includeExternalAskIu = false, includeExternalGuides = false, scopeOverride } = options;
  const { user, loading: authLoading } = useAuth();

  const scope: HistoryScope = useMemo(
    () => scopeOverride ?? getScopeFromUid(user?.uid),
    [scopeOverride, user?.uid]
  );
  const isGuest = scope === "guest";
  const maxItems = getMaxItemsForScope(scope);

  const [items, setItems] = useState<HistoryItemMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorRetrying, setErrorRetrying] = useState(false);
  const [offlineFallback, setOfflineFallback] = useState(false);
  const [saveStatus, setSaveStatus] = useState<HistorySaveStatus>("idle");
  const [limitMessage, setLimitMessage] = useState<string | null>(null);

  const prevUidRef = useRef<string | null | undefined>(undefined);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadExternalAskIu = useCallback(async (activeScope: HistoryScope): Promise<HistoryItemMeta[]> => {
    try {
      const [res, overlay] = await Promise.all([
        fetch("/api/ai/conversations"),
        getAskIuOverlay(activeScope),
      ]);
      if (!res.ok) return [];
      const data = (await res.json()) as { conversations?: ApiConversationRow[] };
      const rows = data.conversations ?? [];
      return rows.map((c) => {
        const ov = overlay[c.id];
        return {
          id: c.id,
          tool: "ask-iu" as const,
          title: ov?.titleOverride || c.title || "Untitled chat",
          summary: `${c.messageCount} message${c.messageCount === 1 ? "" : "s"}`,
          thumbnail: null,
          createdAt: c.createdAt ?? c.updatedAt,
          updatedAt: ov?.updatedAt && ov.updatedAt > c.updatedAt ? ov.updatedAt : c.updatedAt,
          lastOpenedAt: c.updatedAt,
          pinned: Boolean(ov?.pinned),
          deletedAt: ov?.deletedAt ?? null,
          schemaVersion: 1,
          payloadRef: `ai_conversations/${c.id}`,
          source: "ai_conversations" as const,
        };
      });
    } catch {
      return [];
    }
  }, []);

  const loadExternalGuides = useCallback(async (activeScope: HistoryScope): Promise<HistoryItemMeta[]> => {
    if (activeScope === "guest") return [];
    try {
      const res = await fetch("/api/guides");
      if (!res.ok) return [];
      const data = (await res.json()) as { guides?: ApiGuideRow[] };
      const rows = data.guides ?? [];
      return rows.map((g) => ({
        id: g.id,
        tool: "pdf-guides" as const,
        title: g.title || "Untitled guide",
        summary: `${g.difficulty ?? "intermediate"} · ${g.estimatedTime ?? "Build guide"}`,
        thumbnail: null,
        createdAt: g.createdAt,
        updatedAt: g.createdAt,
        lastOpenedAt: g.createdAt,
        pinned: false,
        deletedAt: null,
        schemaVersion: 1,
        payloadRef: `guides/${g.id}`,
        source: "guides" as const,
        extra: { guideId: g.guideId ?? g.id },
      }));
    } catch {
      return [];
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      setErrorRetrying(false);
      const filterTool = tool === "all" ? undefined : tool;

      if (tool === "ask-iu") {
        const askItems = await loadExternalAskIu(scope);
        setItems(askItems);
        setOfflineFallback(false);
        return;
      }

      const [core, askItems, guideItems] = await Promise.all([
        loadHistoryList(scope, filterTool),
        includeExternalAskIu && (tool === "all")
          ? loadExternalAskIu(scope)
          : Promise.resolve<HistoryItemMeta[]>([]),
        includeExternalGuides && (tool === "all" || tool === "pdf-guides")
          ? loadExternalGuides(scope)
          : Promise.resolve<HistoryItemMeta[]>([]),
      ]);

      // Merge without duplicating IDs (e.g. if a guide was also saved in users/{uid}/history)
      const byKey = new Map<string, HistoryItemMeta>();
      for (const item of core.items) {
        byKey.set(`${item.tool}:${item.id}`, item);
      }
      for (const ext of [...askItems, ...guideItems]) {
        const k = `${ext.tool}:${ext.id}`;
        if (!byKey.has(k)) {
          byKey.set(k, ext);
        }
      }

      const merged = Array.from(byKey.values()).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
      setItems(merged);
      setOfflineFallback(core.offlineFallback);
      const active = countActiveItems(merged.filter((i) => i.source !== "ai_conversations"));
      setLimitMessage(active >= maxItems ? getFullMessageForScope(scope) : null);
    } catch {
      setErrorRetrying(true);
    } finally {
      setLoading(false);
    }
  }, [tool, scope, includeExternalAskIu, includeExternalGuides, loadExternalAskIu, loadExternalGuides, maxItems]);

  // Sign-in guest import & sign-out instant hide
  useEffect(() => {
    if (authLoading && !scopeOverride) return;
    const currentUid = scopeOverride
      ? scopeOverride.startsWith("user:")
        ? scopeOverride.slice(5)
        : null
      : user?.uid ?? null;

    const prevUid = prevUidRef.current;
    prevUidRef.current = currentUid;

    if (prevUid && !currentUid) {
      // User signed out — hide cloud history immediately before loading guest list
      setItems([]);
      setLimitMessage(null);
      setSaveStatus("idle");
      setLoading(true);
    }

    let cancelled = false;
    (async () => {
      // Import guest IndexedDB items on ANY transition into a signed-in account
      // (both in-page modal sign-in and full-reload /sign-in). Deduplicated by ID and no-op when empty.
      if (currentUid && prevUid !== currentUid) {
        await importGuestHistoryIntoUser(currentUid).catch(() => {});
      }
      if (!cancelled) {
        await refresh();
        if (currentUid) {
          void syncPendingHistory(`user:${currentUid}`).then((res) => {
            if (res.syncedCount > 0 && !cancelled) void refresh();
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authLoading, scopeOverride, user?.uid, refresh]);

  // Multi-tab BroadcastChannel & online/offline reconnect sync
  useEffect(() => {
    const unsub = subscribeHistoryChanges((changedScope) => {
      if (changedScope === scope) {
        void refresh();
      }
    });

    const onOnline = () => {
      setOfflineFallback(false);
      if (scope.startsWith("user:")) {
        void syncPendingHistory(scope).then(() => {
          setSaveStatus("saved");
          void refresh();
        });
      }
    };
    const onOffline = () => {
      setOfflineFallback(true);
      setSaveStatus("offline");
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      unsub();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [scope, refresh]);

  const markSavedTransient = useCallback((nextStatus: HistorySaveStatus) => {
    setSaveStatus(nextStatus);
    if (savedResetRef.current) clearTimeout(savedResetRef.current);
    if (nextStatus === "saved") {
      savedResetRef.current = setTimeout(() => {
        setSaveStatus("saved");
      }, 1500);
    }
  }, []);

  const saveNow = useCallback(
    async (input: SaveInput): Promise<HistorySaveResult> => {
      const targetTool = input.tool ?? (tool === "all" ? "concept-studio" : tool);
      setSaveStatus("saving");
      const res = await saveHistoryItem({
        scope,
        id: input.id,
        tool: targetTool,
        title: input.title,
        summary: input.summary,
        thumbnail: input.thumbnail,
        schemaVersion: input.schemaVersion,
        payload: input.payload,
        pinned: input.pinned,
        extra: input.extra,
      });

      if (!res.ok) {
        if (res.reason === "full") {
          setSaveStatus("full");
          setLimitMessage(res.message ?? getFullMessageForScope(scope));
        } else {
          setSaveStatus("retrying");
        }
        return res;
      }

      setLimitMessage(null);
      if (res.reason === "offline") {
        setOfflineFallback(true);
        markSavedTransient("offline");
      } else {
        setOfflineFallback(false);
        markSavedTransient("saved");
      }
      await refresh();
      return res;
    },
    [scope, tool, markSavedTransient, refresh]
  );

  const autosave = useCallback(
    (input: SaveInput, debounceMs = HISTORY_AUTOSAVE_DEBOUNCE_MS) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      setSaveStatus("saving");
      debounceTimerRef.current = setTimeout(() => {
        void saveNow(input);
      }, debounceMs);
    },
    [saveNow]
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (savedResetRef.current) clearTimeout(savedResetRef.current);
    };
  }, []);

  const openItem = useCallback(
    async (itemId: string) => {
      return openHistoryItemPayload(scope, itemId);
    },
    [scope]
  );

  const rename = useCallback(
    async (item: HistoryItemMeta, nextTitle: string): Promise<boolean> => {
      const clean = nextTitle.trim().slice(0, 120);
      if (!clean) return false;

      if (item.source === "ai_conversations") {
        try {
          await fetch(`/api/ai/conversations/${encodeURIComponent(item.id)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: clean }),
          });
          await patchAskIuOverlay(scope, item.id, { titleOverride: clean });
          await refresh();
          return true;
        } catch {
          await patchAskIuOverlay(scope, item.id, { titleOverride: clean });
          await refresh();
          return true;
        }
      }

      await patchHistoryItemMeta(scope, item.id, { title: clean });
      await refresh();
      return true;
    },
    [scope, refresh]
  );

  const togglePin = useCallback(
    async (item: HistoryItemMeta): Promise<void> => {
      const nextPinned = !item.pinned;
      if (item.source === "ai_conversations") {
        await patchAskIuOverlay(scope, item.id, { pinned: nextPinned });
        await refresh();
        return;
      }
      await patchHistoryItemMeta(scope, item.id, { pinned: nextPinned });
      await refresh();
    },
    [scope, refresh]
  );

  const duplicate = useCallback(
    async (item: HistoryItemMeta): Promise<HistorySaveResult> => {
      if (item.source === "ai_conversations" || item.source === "guides") {
        return { ok: false, reason: "error", message: "Start a new item to branch from this." };
      }
      const res = await duplicateHistoryItem(scope, item.id);
      if (!res.ok && res.reason === "full") {
        setLimitMessage(res.message ?? getFullMessageForScope(scope));
        setSaveStatus("full");
      }
      await refresh();
      return res;
    },
    [scope, refresh]
  );

  const softDelete = useCallback(
    async (item: HistoryItemMeta): Promise<void> => {
      const deletedAt = new Date().toISOString();
      if (item.source === "ai_conversations") {
        await patchAskIuOverlay(scope, item.id, { deletedAt });
        await refresh();
        return;
      }
      await patchHistoryItemMeta(scope, item.id, { deletedAt, pinned: false });
      await refresh();
    },
    [scope, refresh]
  );

  const restore = useCallback(
    async (item: HistoryItemMeta): Promise<void> => {
      if (item.source === "ai_conversations") {
        await patchAskIuOverlay(scope, item.id, { deletedAt: null });
        await refresh();
        return;
      }
      await patchHistoryItemMeta(scope, item.id, { deletedAt: null });
      await refresh();
    },
    [scope, refresh]
  );

  const hardDelete = useCallback(
    async (item: HistoryItemMeta): Promise<void> => {
      if (item.source === "ai_conversations") {
        await fetch(`/api/ai/conversations/${encodeURIComponent(item.id)}`, {
          method: "DELETE",
        }).catch(() => {});
        await removeAskIuOverlay(scope, item.id);
        await refresh();
        return;
      }
      if (item.source === "guides") {
        await fetch(`/api/guides/${encodeURIComponent(item.id)}/download`, {
          method: "DELETE",
        }).catch(() => {});
        await refresh();
        return;
      }
      await hardDeleteHistoryItem(scope, item.id);
      await refresh();
    },
    [scope, refresh]
  );

  const activeCount = useMemo(() => countActiveItems(items), [items]);
  const isFull = activeCount >= maxItems;

  return {
    scope,
    isGuest,
    user,
    items,
    loading,
    errorRetrying,
    offlineFallback,
    saveStatus,
    limitMessage,
    activeCount,
    maxItems,
    isFull,
    refresh,
    saveNow,
    autosave,
    openItem,
    rename,
    togglePin,
    duplicate,
    softDelete,
    restore,
    hardDelete,
  };
}
