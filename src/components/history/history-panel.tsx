"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  History,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import {
  formatRelativeTime,
  getDaysLeftUntilPurge,
  groupHistoryItems,
} from "@/lib/history/grouping";
import { filterHistoryItems } from "@/lib/history/search";
import {
  HISTORY_GUEST_NOTICE,
  type HistoryItemMeta,
  type HistorySaveStatus,
  type HistoryToolId,
} from "@/lib/history/types";
import { getToolDisplayLabel, HistoryToolIcon } from "./history-tool-icon";

export interface HistoryExtraAction {
  label: string;
  onSelect: (item: HistoryItemMeta) => void;
  testId?: string;
}

export interface HistoryPanelProps {
  tool: HistoryToolId | "all";
  items: HistoryItemMeta[];
  activeId?: string | null;
  loading?: boolean;
  errorRetrying?: boolean;
  offlineFallback?: boolean;
  saveStatus?: HistorySaveStatus;
  isGuest?: boolean;
  activeCount?: number;
  maxItems?: number;
  limitMessage?: string | null;
  /** Show tool chip on each row (useful in cross-tool /history view). */
  showToolChip?: boolean;
  /** Default desktop expanded state; persisted per tool in localStorage. */
  defaultOpen?: boolean;
  /** Full-page standalone mode (no desktop collapse rail, used by /history). */
  fullWidth?: boolean;
  /** Optional header label override (defaults to "History"). */
  title?: string;
  /** Optional extra empty state CTA label. */
  emptyCtaLabel?: string;
  /** Optional extra menu actions per item (e.g. "Download PDF again"). */
  extraActions?: HistoryExtraAction[];
  /** Optional slot below search (e.g. tool filter chips on /history). */
  filterSlot?: React.ReactNode;
  onSelect: (item: HistoryItemMeta) => void;
  onNew: () => void;
  onRename: (item: HistoryItemMeta, nextTitle: string) => Promise<boolean> | void;
  onTogglePin: (item: HistoryItemMeta) => Promise<void> | void;
  onDuplicate?: (item: HistoryItemMeta) => Promise<{ ok: boolean; message?: string } | void> | void;
  onDelete: (item: HistoryItemMeta) => Promise<void> | void;
  onRestore: (item: HistoryItemMeta) => Promise<void> | void;
  onHardDelete?: (item: HistoryItemMeta) => Promise<void> | void;
  onRetry?: () => void;
  className?: string;
}

function getCollapseStorageKey(tool: string): string {
  return `iyou_history_collapsed:${tool}`;
}

export function HistoryPanel({
  tool,
  items,
  activeId = null,
  loading = false,
  errorRetrying = false,
  offlineFallback = false,
  saveStatus = "idle",
  isGuest = false,
  activeCount,
  maxItems,
  limitMessage = null,
  showToolChip = false,
  defaultOpen = true,
  fullWidth = false,
  title = "History",
  emptyCtaLabel = "Create your first design",
  extraActions = [],
  filterSlot,
  onSelect,
  onNew,
  onRename,
  onTogglePin,
  onDuplicate,
  onDelete,
  onRestore,
  onHardDelete,
  onRetry,
  className = "",
}: HistoryPanelProps) {
  const [collapsed, setCollapsed] = useState(!defaultOpen);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [showDeleted, setShowDeleted] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  // Deterministic SSR/prerender clock — populated on client mount so Next.js Cache Components never sees Date.now() during prerender
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setNowMs(Date.now());
    });
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const searchRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swipeStartXRef = useRef<number | null>(null);

  // Restore desktop collapsed preference
  useEffect(() => {
    if (fullWidth || typeof window === "undefined") return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(getCollapseStorageKey(tool));
        if (saved === "1") setCollapsed(true);
        else if (saved === "0") setCollapsed(false);
      } catch {
        // ignore storage errors
      }
    });
    return () => {
      active = false;
    };
  }, [tool, fullWidth]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(getCollapseStorageKey(tool), next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Global `/` focuses search when user isn't typing in another input
  useEffect(() => {
    const onGlobalKey = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (e.key === "/" && !isEditable && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (!collapsed || drawerOpen || fullWidth) {
          e.preventDefault();
          searchRef.current?.focus();
        }
      } else if (e.key === "Escape") {
        setMenuOpenId(null);
        setRenamingId(null);
        if (drawerOpen) setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, [collapsed, drawerOpen, fullWidth]);

  // Close row menu when clicking outside
  useEffect(() => {
    if (!menuOpenId) return;
    const onDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setMenuOpenId(null);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [menuOpenId]);

  const filteredItems = useMemo(
    () => filterHistoryItems(items, searchQuery),
    [items, searchQuery]
  );

  const grouped = useMemo(
    () => groupHistoryItems(filteredItems, nowMs || 0),
    [filteredItems, nowMs]
  );

  const flatVisibleActive = useMemo(
    () => [
      ...grouped.pinned,
      ...grouped.today,
      ...grouped.yesterday,
      ...grouped.previous7Days,
      ...grouped.older,
    ],
    [grouped]
  );

  const handleSoftDeleteWithUndo = async (item: HistoryItemMeta) => {
    setMenuOpenId(null);
    await onDelete(item);
    toast(`Moved "${item.title}" to Recently deleted`, {
      type: "info",
      action: {
        label: "Undo",
        testId: "history-undo-btn",
        onClick: () => {
          void onRestore(item);
        },
      },
    });
  };

  const commitRename = async (item: HistoryItemMeta) => {
    const clean = renameValue.trim();
    setRenamingId(null);
    if (clean && clean !== item.title) {
      await onRename(item, clean);
    }
  };

  const handleListKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.tagName === "INPUT" && target !== searchRef.current) return;
    if (flatVisibleActive.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocusedIndex((prev) => Math.min(flatVisibleActive.length - 1, prev + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocusedIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === "Enter" && focusedIndex >= 0 && flatVisibleActive[focusedIndex]) {
      e.preventDefault();
      const item = flatVisibleActive[focusedIndex]!;
      onSelect(item);
      setDrawerOpen(false);
    } else if (
      e.key === "Delete" &&
      target !== searchRef.current &&
      focusedIndex >= 0 &&
      flatVisibleActive[focusedIndex]
    ) {
      e.preventDefault();
      void handleSoftDeleteWithUndo(flatVisibleActive[focusedIndex]!);
    }
  };

  const handleSwipeStart = (e: PointerEvent<HTMLDivElement>) => {
    swipeStartXRef.current = e.clientX;
  };
  const handleSwipeEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (swipeStartXRef.current === null) return;
    const dx = e.clientX - swipeStartXRef.current;
    swipeStartXRef.current = null;
    if (dx < -60) {
      setDrawerOpen(false);
    }
  };

  const saveIndicatorText =
    saveStatus === "saving"
      ? "Saving…"
      : saveStatus === "saved"
        ? "Saved"
        : saveStatus === "offline" || offlineFallback
          ? "Offline · saved locally"
          : saveStatus === "full"
            ? "History full"
            : saveStatus === "retrying"
              ? "Retrying…"
              : null;

  const renderRow = (item: HistoryItemMeta, idxInFlat: number) => {
    const isActive = activeId === item.id;
    const isFocused = focusedIndex === idxInFlat;
    const isRenaming = renamingId === item.id;
    const isMenuOpen = menuOpenId === item.id;

    return (
      <div
        key={`${item.tool}:${item.id}`}
        data-testid={`history-item-${item.id}`}
        data-active={isActive ? "true" : undefined}
        className={`group relative flex items-center gap-2.5 rounded-xl border px-2 py-2 text-left transition-colors ${
          isActive
            ? "border-primary/60 bg-primary/10 text-text"
            : isFocused
              ? "border-primary/40 bg-surface-2 text-text"
              : "border-transparent hover:border-border hover:bg-surface-2/80 text-text"
        }`}
        onPointerDown={() => {
          if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = setTimeout(() => {
            setMenuOpenId(item.id);
          }, 500);
        }}
        onPointerUp={() => {
          if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
          }
        }}
        onPointerCancel={() => {
          if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
          }
        }}
      >
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          onClick={() => {
            if (isRenaming) return;
            setFocusedIndex(idxInFlat);
            onSelect(item);
            setDrawerOpen(false);
          }}
        >
          {/* Thumbnail or crisp icon tile */}
          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-bg">
            {item.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.thumbnail}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <HistoryToolIcon tool={item.tool} className="h-4 w-4 text-primary" />
            )}
          </span>

          <span className="min-w-0 flex-1">
            {isRenaming ? (
              <input
                type="text"
                autoFocus
                data-testid={`history-rename-input-${item.id}`}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onBlur={() => void commitRename(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void commitRename(item);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setRenamingId(null);
                  }
                }}
                className="w-full rounded-md border border-primary bg-bg px-1.5 py-0.5 text-xs text-text outline-none"
              />
            ) : (
              <span className="block truncate text-xs font-medium text-text">
                {item.title}
              </span>
            )}
            <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
              {showToolChip && (
                <span className="rounded-full border border-border bg-surface px-1.5 py-0.5 text-[9px] font-medium text-text">
                  {getToolDisplayLabel(item.tool)}
                </span>
              )}
              {item.pinned && <Pin className="h-2.5 w-2.5 text-primary" />}
              <span>{nowMs > 0 ? formatRelativeTime(item.updatedAt, nowMs) : ""}</span>
              {item.pendingSync && (
                <span className="text-warning" title="Saved locally, will sync when online">
                  · local
                </span>
              )}
            </span>
          </span>
        </button>

        {/* Row menu trigger (hover on desktop, always tappable on mobile) */}
        <button
          type="button"
          aria-label={`Actions for ${item.title}`}
          data-testid={`history-item-menu-${item.id}`}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpenId((prev) => (prev === item.id ? null : item.id));
          }}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted transition-opacity hover:bg-bg hover:text-text lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>

        {isMenuOpen && (
          <div
            role="menu"
            data-testid={`history-menu-popover-${item.id}`}
            onClick={(e) => e.stopPropagation()}
            className="absolute right-2 top-11 z-40 min-w-[152px] rounded-xl border border-border bg-surface p-1 text-xs shadow-xl"
          >
            <button
              type="button"
              role="menuitem"
              data-testid="history-action-rename"
              onClick={() => {
                setMenuOpenId(null);
                setRenameValue(item.title);
                setRenamingId(item.id);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-surface-2"
            >
              <Pencil className="h-3.5 w-3.5 text-muted" /> Rename
            </button>
            <button
              type="button"
              role="menuitem"
              data-testid="history-action-pin"
              onClick={() => {
                setMenuOpenId(null);
                void onTogglePin(item);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-surface-2"
            >
              {item.pinned ? (
                <>
                  <PinOff className="h-3.5 w-3.5 text-muted" /> Unpin
                </>
              ) : (
                <>
                  <Pin className="h-3.5 w-3.5 text-muted" /> Pin
                </>
              )}
            </button>
            {onDuplicate && item.source !== "ai_conversations" && item.source !== "guides" && (
              <button
                type="button"
                role="menuitem"
                data-testid="history-action-duplicate"
                onClick={async () => {
                  setMenuOpenId(null);
                  const res = await onDuplicate(item);
                  if (res && !res.ok && res.message) {
                    toast(res.message, { type: "warning" });
                  }
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-surface-2"
              >
                <Copy className="h-3.5 w-3.5 text-muted" /> Duplicate
              </button>
            )}
            {extraActions.map((act) => (
              <button
                key={act.label}
                type="button"
                role="menuitem"
                data-testid={act.testId ?? `history-action-${act.label.toLowerCase().replace(/\s+/g, "-")}`}
                onClick={() => {
                  setMenuOpenId(null);
                  act.onSelect(item);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-surface-2"
              >
                {act.label}
              </button>
            ))}
            <button
              type="button"
              role="menuitem"
              data-testid="history-action-delete"
              onClick={() => void handleSoftDeleteWithUndo(item)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-danger hover:bg-surface-2"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        )}
      </div>
    );
  };

  let runningFlatIndex = 0;
  const renderGroup = (key: string, label: string, groupItems: HistoryItemMeta[]) => {
    if (groupItems.length === 0) return null;
    return (
      <section key={key} data-testid={`history-group-${key}`} className="space-y-1">
        <h3 className="px-2 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted">
          {label}
        </h3>
        <div className="space-y-0.5">
          {groupItems.map((item) => {
            const idx = runningFlatIndex++;
            return renderRow(item, idx);
          })}
        </div>
      </section>
    );
  };

  const renderPanelContent = (isDrawer: boolean) => (
    <div
      ref={isDrawer ? undefined : panelRef}
      data-testid={isDrawer ? "history-drawer-inner" : "history-panel-inner"}
      onKeyDown={handleListKeyDown}
      className="flex h-full flex-col gap-2.5 text-text"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <History className="h-4 w-4 shrink-0 text-primary" />
            <h2 className="truncate font-heading text-sm font-bold text-text">{title}</h2>
            {typeof activeCount === "number" && typeof maxItems === "number" && (
              <span
                data-testid="history-count-badge"
                className="rounded-full border border-border bg-bg px-1.5 py-0.5 text-[10px] text-muted"
              >
                {activeCount}/{maxItems}
              </span>
            )}
          </div>
          {saveIndicatorText && (
            <div
              data-testid="history-save-status"
              className="mt-0.5 text-[10px] text-muted"
            >
              {saveIndicatorText}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="history-new-btn"
            onClick={() => {
              onNew();
              if (isDrawer) setDrawerOpen(false);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-fg hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </button>
          {isDrawer ? (
            <button
              type="button"
              data-testid="history-drawer-close"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close history"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border hover:bg-surface-2"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : !fullWidth ? (
            <button
              type="button"
              data-testid="history-collapse-btn"
              onClick={toggleCollapsed}
              aria-label="Collapse history"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border hover:bg-surface-2"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
        <input
          ref={searchRef}
          type="search"
          data-testid="history-search"
          placeholder="Search history… (/)"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setFocusedIndex(-1);
          }}
          className="w-full rounded-full border border-border bg-bg py-1.5 pl-8 pr-7 text-xs text-text placeholder:text-muted focus:border-primary focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            aria-label="Clear search"
            data-testid="history-search-clear"
            onClick={() => setSearchQuery("")}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted hover:text-text"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {filterSlot}

      {/* Guest calm notice */}
      {isGuest && (
        <div
          data-testid="history-guest-notice"
          className="rounded-xl border border-border bg-bg px-2.5 py-2 text-[11px] leading-snug text-muted"
        >
          {HISTORY_GUEST_NOTICE}
        </div>
      )}

      {/* Limit full banner */}
      {limitMessage && (
        <div
          data-testid="history-limit-banner"
          className="rounded-xl border border-warning/40 bg-warning/10 px-2.5 py-2 text-[11px] leading-snug text-warning"
        >
          {limitMessage}
        </div>
      )}

      {/* Quiet error retry state */}
      {errorRetrying && (
        <div
          data-testid="history-retry-banner"
          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg px-2.5 py-2 text-[11px] text-muted"
        >
          <span>Couldn&apos;t refresh just now.</span>
          {onRetry && (
            <button
              type="button"
              data-testid="history-retry-btn"
              onClick={onRetry}
              className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] text-text hover:bg-surface-2"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          )}
        </div>
      )}

      {/* Scrollable List */}
      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {loading ? (
          <div data-testid="history-loading" className="space-y-2 px-1 py-2">
            {[0, 1, 2, 3].map((k) => (
              <div key={k} className="flex items-center gap-2.5">
                <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-3/4 rounded" />
                  <Skeleton className="h-2.5 w-1/2 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : flatVisibleActive.length === 0 ? (
          <div
            data-testid="history-empty"
            className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-border px-3 py-8 text-center"
          >
            <History className="h-5 w-5 text-muted" />
            <p className="text-xs text-muted">
              {searchQuery.trim()
                ? "No matches for your search."
                : "Nothing saved here yet."}
            </p>
            {!searchQuery.trim() && (
              <button
                type="button"
                data-testid="history-create-first"
                onClick={() => {
                  onNew();
                  if (isDrawer) setDrawerOpen(false);
                }}
                className="rounded-full bg-primary px-3 py-1.5 text-[11px] font-semibold text-primary-fg hover:opacity-90"
              >
                {emptyCtaLabel}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-1 pb-2">
            {renderGroup("pinned", "Pinned", grouped.pinned)}
            {renderGroup("today", "Today", grouped.today)}
            {renderGroup("yesterday", "Yesterday", grouped.yesterday)}
            {renderGroup("previous-7-days", "Previous 7 days", grouped.previous7Days)}
            {renderGroup("older", "Older", grouped.older)}
          </div>
        )}
      </div>

      {/* Recently Deleted collapsible section */}
      {grouped.recentlyDeleted.length > 0 && (
        <div className="border-t border-border pt-2">
          <button
            type="button"
            data-testid="history-recently-deleted-toggle"
            onClick={() => setShowDeleted((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-[11px] text-muted hover:bg-surface-2 hover:text-text"
          >
            <span className="inline-flex items-center gap-1.5">
              <Trash2 className="h-3.5 w-3.5" />
              Recently deleted ({grouped.recentlyDeleted.length})
            </span>
            {showDeleted ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>

          {showDeleted && (
            <div
              data-testid="history-recently-deleted-list"
              className="mt-1 max-h-40 space-y-1 overflow-y-auto px-1"
            >
              {grouped.recentlyDeleted.map((item) => (
                <div
                  key={`del:${item.id}`}
                  data-testid={`history-deleted-item-${item.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg px-2 py-1.5 text-[11px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-muted">{item.title}</div>
                    {item.deletedAt && nowMs > 0 && (
                      <div className="text-[9px] text-muted">
                        {getDaysLeftUntilPurge(item.deletedAt, 30, nowMs)}d left
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      data-testid={`history-restore-${item.id}`}
                      onClick={() => void onRestore(item)}
                      aria-label={`Restore ${item.title}`}
                      className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] text-text hover:border-primary hover:text-primary"
                    >
                      <RotateCcw className="h-2.5 w-2.5" /> Restore
                    </button>
                    {onHardDelete && (
                      <button
                        type="button"
                        data-testid={`history-hard-delete-${item.id}`}
                        onClick={() => void onHardDelete(item)}
                        aria-label={`Delete ${item.title} forever`}
                        className="rounded-full p-1 text-danger hover:bg-surface-2"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  // Standalone full-width mode (/history page)
  if (fullWidth) {
    return (
      <div
        ref={panelRef}
        data-testid="history-panel"
        className={`rounded-2xl border border-border bg-surface p-4 ${className}`}
      >
        {renderPanelContent(false)}
      </div>
    );
  }

  return (
    <>
      {/* Mobile History drawer trigger button */}
      <button
        type="button"
        data-testid="history-mobile-toggle"
        onClick={() => setDrawerOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text hover:bg-surface-2 lg:hidden"
      >
        <History className="h-3.5 w-3.5 text-primary" />
        History
      </button>

      {/* Mobile Left Drawer with swipe-left to close */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-[140] flex lg:hidden"
          data-testid="history-drawer-backdrop"
        >
          <div
            data-testid="history-drawer"
            onPointerDown={handleSwipeStart}
            onPointerUp={handleSwipeEnd}
            className="relative flex h-full w-[82vw] max-w-[300px] flex-col rounded-r-2xl border-r border-border bg-surface p-3 shadow-2xl"
          >
            {renderPanelContent(true)}
          </div>
          <button
            type="button"
            aria-label="Close history drawer"
            className="flex-1 bg-black/70 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
        </div>
      )}

      {/* Desktop Collapsible Left Column */}
      <aside
        data-testid="history-panel"
        data-collapsed={collapsed ? "true" : "false"}
        className={`hidden shrink-0 flex-col rounded-2xl border border-border bg-surface transition-[width] duration-200 lg:flex ${
          collapsed ? "w-11 items-center p-2" : "w-[272px] p-3"
        } ${className}`}
      >
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              data-testid="history-expand-btn"
              onClick={toggleCollapsed}
              aria-label="Expand history"
              title="Open History"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border hover:bg-surface-2"
            >
              <PanelLeftOpen className="h-4 w-4 text-primary" />
            </button>
            <button
              type="button"
              data-testid="history-collapsed-new-btn"
              onClick={onNew}
              aria-label="New design"
              title="New"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-fg hover:opacity-90"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        ) : (
          renderPanelContent(false)
        )}
      </aside>
    </>
  );
}
