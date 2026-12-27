"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileDown, Trash2, Sparkles, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/toast";
import { HistoryPanel } from "@/components/history/history-panel";
import { useHistory } from "@/hooks/use-history";
import type { HistoryItemMeta } from "@/lib/history/types";

export interface SavedGuideSummary {
  id: string;
  guideId: string;
  title: string;
  difficulty: string;
  estimatedTime: string;
  createdAt: string;
  warnings?: string[];
}

export function GuidesClient({
  initialGuides,
  remainingToday,
  dailyLimit,
}: {
  initialGuides: SavedGuideSummary[];
  remainingToday: number;
  dailyLimit: number;
}) {
  const router = useRouter();
  const [guides, setGuides] = useState(initialGuides);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedGuideId, setSelectedGuideId] = useState<string | null>(null);

  const guideHistory = useHistory({
    tool: "pdf-guides",
    includeExternalGuides: true,
  });

  // Merge server-rendered initialGuides into History list without duplicates (stores metadata only, never PDF bytes)
  const historyItems = useMemo<HistoryItemMeta[]>(() => {
    const byId = new Map<string, HistoryItemMeta>();
    for (const item of guideHistory.items) {
      byId.set(item.id, item);
    }
    for (const g of guides) {
      if (!byId.has(g.id)) {
        byId.set(g.id, {
          id: g.id,
          tool: "pdf-guides",
          title: g.title,
          summary: `${g.difficulty} · ${g.estimatedTime}`,
          thumbnail: null,
          createdAt: g.createdAt,
          updatedAt: g.createdAt,
          lastOpenedAt: g.createdAt,
          pinned: false,
          deletedAt: null,
          schemaVersion: 1,
          payloadRef: `guides/${g.id}`,
          source: "guides",
          extra: { guideId: g.guideId },
        });
      }
    }
    return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [guideHistory.items, guides]);

  const handleDownload = async (id: string) => {
    setDownloadingId(id);
    try {
      const res = await fetch(`/api/guides/${encodeURIComponent(id)}/download`);
      if (!res.ok) {
        toast("Could not generate download link", { type: "error" });
        return;
      }
      const data = (await res.json()) as { url: string };
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch {
      toast("Download failed", { type: "error" });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/guides/${encodeURIComponent(id)}/download`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast("Failed to delete guide", { type: "error" });
        return;
      }
      setGuides((prev) => prev.filter((g) => g.id !== id));
      toast("Guide deleted", { type: "success" });
    } catch {
      toast("Failed to delete guide", { type: "error" });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <HistoryPanel
        tool="pdf-guides"
        items={historyItems}
        activeId={selectedGuideId}
        loading={guideHistory.loading && historyItems.length === 0}
        errorRetrying={guideHistory.errorRetrying}
        offlineFallback={guideHistory.offlineFallback}
        isGuest={guideHistory.isGuest}
        activeCount={historyItems.filter((i) => !i.deletedAt).length}
        maxItems={guideHistory.maxItems}
        extraActions={[
          {
            label: "Download PDF again",
            testId: "history-action-download-pdf",
            onSelect: (item) => void handleDownload(item.id),
          },
        ]}
        onSelect={(item) => {
          setSelectedGuideId(item.id);
          const el = document.querySelector(`[data-testid="guide-row-${item.id}"]`);
          el?.scrollIntoView({ behavior: "smooth", block: "center" });
        }}
        onNew={() => {
          router.push("/ai");
        }}
        onRename={guideHistory.rename}
        onTogglePin={guideHistory.togglePin}
        onDelete={guideHistory.softDelete}
        onRestore={guideHistory.restore}
        onHardDelete={async (item) => {
          await handleDelete(item.id);
          await guideHistory.refresh();
        }}
        onRetry={() => void guideHistory.refresh()}
        emptyCtaLabel="Create your first guide"
        className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-120px)]"
      />

      <div className="min-w-0 flex-1 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-bold text-text">My PDF Guides</h1>
            <p className="text-sm text-muted">
              Step-by-step build guides with wiring diagrams ({remainingToday} of {dailyLimit} left today).
            </p>
          </div>
          <Link href="/ai">
            <Button variant="ai" size="sm" data-testid="guides-new-ai">
              <Sparkles className="h-4 w-4" />
              Create in AI Assistant
            </Button>
          </Link>
        </div>

        {guides.length === 0 ? (
          <div
            data-testid="guides-empty-state"
            className="rounded-2xl border border-border bg-surface p-10 text-center space-y-3"
          >
            <p className="font-heading text-base font-semibold text-text">No guides yet</p>
            <p className="text-sm text-muted">
              Ask InnovativeyoU AI to plan a project, then click &ldquo;Create PDF guide&rdquo;.
            </p>
            <Link href="/ai">
              <Button variant="ai" size="sm">
                Open AI Assistant
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {guides.map((g) => (
              <div
                key={g.id}
                data-testid={`guide-row-${g.id}`}
                className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-surface p-4 ${
                  selectedGuideId === g.id ? "border-primary/70" : "border-border"
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-heading text-base font-semibold text-text truncate">
                      {g.title}
                    </h2>
                    <Badge variant="ai">{g.difficulty}</Badge>
                  </div>
                  <p className="text-xs text-muted">
                    Estimated time (estimate): {g.estimatedTime} &bull; Created{" "}
                    {new Date(g.createdAt).toLocaleDateString("en-IN")}
                  </p>
                  {g.warnings && g.warnings.length > 0 && (
                    <p className="inline-flex items-center gap-1 text-xs text-warning">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {g.warnings.length} validation warning(s)
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ai"
                    size="sm"
                    disabled={downloadingId === g.id}
                    onClick={() => handleDownload(g.id)}
                    data-testid={`guide-download-${g.id}`}
                  >
                    <FileDown className="h-4 w-4" />
                    {downloadingId === g.id ? "Preparing..." : "Download PDF"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={deletingId === g.id}
                    onClick={() => handleDelete(g.id)}
                    aria-label={`Delete ${g.title}`}
                    data-testid={`guide-delete-${g.id}`}
                  >
                    <Trash2 className="h-4 w-4 text-danger" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
