"use client";

import { useState } from "react";
import Link from "next/link";
import { FileDown, Trash2, Sparkles, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/toast";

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
  const [guides, setGuides] = useState(initialGuides);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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
    <div className="space-y-6">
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
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-4"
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
  );
}
