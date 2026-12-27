"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { HistoryPanel } from "@/components/history/history-panel";
import { HistoryToolIcon } from "@/components/history/history-tool-icon";
import { useHistory } from "@/hooks/use-history";
import { getHistoryAdapter, listHistoryAdapters } from "@/lib/history/registry";
import { conceptStudioAdapter } from "@/lib/history/adapters/concept-studio";
import type { HistoryItemMeta, HistoryToolId } from "@/lib/history/types";
import { toast } from "@/components/ui/toast";

export function AllHistoryClient() {
  const router = useRouter();
  const [selectedTool, setSelectedTool] = useState<HistoryToolId | "all">("all");
  const history = useHistory({
    tool: "all",
    includeExternalAskIu: true,
    includeExternalGuides: true,
  });

  const adapters = useMemo(() => listHistoryAdapters(), []);

  const filteredByTool = useMemo(() => {
    if (selectedTool === "all") return history.items;
    return history.items.filter((i) => i.tool === selectedTool);
  }, [history.items, selectedTool]);

  const countsByTool = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of history.items) {
      if (item.deletedAt) continue;
      map.set(item.tool, (map.get(item.tool) ?? 0) + 1);
    }
    return map;
  }, [history.items]);

  const handleOpenItem = async (item: HistoryItemMeta) => {
    const adapter = getHistoryAdapter(item.tool);
    if (item.tool === "concept-studio") {
      const opened = await history.openItem(item.id);
      if (opened) {
        const migrated = conceptStudioAdapter.migrate(
          opened.payload.data,
          opened.payload.schemaVersion
        );
        try {
          window.sessionStorage.setItem(
            `iyou_studio_proj:${item.id}`,
            JSON.stringify({
              project: migrated.project,
              version: migrated.versions[0],
              versions: migrated.versions,
              activeVersionNum: migrated.activeVersionNum,
              mainMode: migrated.mainMode,
              leftTab: migrated.leftTab,
              mobileTab: migrated.mobileTab,
              catalogueByKey: {},
            })
          );
        } catch {
          // non-fatal
        }
      }
    }
    router.push(adapter.getItemRoute(item));
  };

  const filterChips = (
    <div
      className="flex flex-wrap items-center gap-1.5 pb-1"
      role="tablist"
      aria-label="Filter history by tool"
      data-testid="history-tool-filters"
    >
      <button
        type="button"
        role="tab"
        aria-selected={selectedTool === "all"}
        data-testid="history-filter-all"
        onClick={() => setSelectedTool("all")}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
          selectedTool === "all"
            ? "border-primary bg-primary text-primary-fg"
            : "border-border bg-bg text-muted hover:text-text"
        }`}
      >
        All ({history.activeCount})
      </button>
      {adapters.map((adapter) => {
        const count = countsByTool.get(adapter.tool) ?? 0;
        const active = selectedTool === adapter.tool;
        return (
          <button
            key={adapter.tool}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={`history-filter-${adapter.tool}`}
            onClick={() => setSelectedTool(adapter.tool)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              active
                ? "border-primary bg-primary text-primary-fg"
                : "border-border bg-bg text-muted hover:text-text"
            }`}
          >
            <HistoryToolIcon tool={adapter.tool} className="h-3.5 w-3.5" />
            <span>{adapter.shortLabel}</span>
            {count > 0 && <span className="opacity-75">({count})</span>}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6" data-testid="all-history-page">
      <div className="space-y-1">
        <h1 className="font-heading text-3xl font-bold tracking-tight text-text">
          All History
        </h1>
        <p className="text-sm text-muted">
          Everything you created across Concept Studio, Ask IU, PDF Guides, Circuit Simulator, PCB Studio, Print Prep, Blocks, DXF Export, and Reports.
        </p>
      </div>

      <HistoryPanel
        tool="all"
        fullWidth
        showToolChip
        title="Saved designs & chats"
        items={filteredByTool}
        loading={history.loading}
        errorRetrying={history.errorRetrying}
        offlineFallback={history.offlineFallback}
        saveStatus={history.saveStatus}
        isGuest={history.isGuest}
        activeCount={history.activeCount}
        maxItems={history.maxItems}
        limitMessage={history.limitMessage}
        filterSlot={filterChips}
        emptyCtaLabel="Open Concept Studio"
        extraActions={[
          {
            label: "Download PDF again",
            testId: "history-action-download-pdf",
            onSelect: (item) => {
              if (item.tool !== "pdf-guides") {
                toast("PDF regeneration is available for PDF Guides.", { type: "info" });
                return;
              }
              void fetch(`/api/guides/${encodeURIComponent(item.id)}/download`)
                .then((res) => (res.ok ? res.json() : null))
                .then((data: { url?: string } | null) => {
                  if (data?.url) {
                    window.open(data.url, "_blank", "noopener,noreferrer");
                  } else {
                    toast("Could not generate download link", { type: "error" });
                  }
                })
                .catch(() => toast("Could not generate download link", { type: "error" }));
            },
          },
        ]}
        onSelect={(item) => void handleOpenItem(item)}
        onNew={() => {
          if (selectedTool === "all") {
            router.push("/workspace/studio");
          } else {
            router.push(getHistoryAdapter(selectedTool).route);
          }
        }}
        onRename={history.rename}
        onTogglePin={history.togglePin}
        onDuplicate={history.duplicate}
        onDelete={history.softDelete}
        onRestore={history.restore}
        onHardDelete={history.hardDelete}
        onRetry={() => void history.refresh()}
        className="min-h-[520px]"
      />
    </div>
  );
}
