import type { HistoryAdapter } from "@/lib/history/types";

export interface PdfGuideHistoryState {
  guideId: string;
  title: string;
  difficulty: string;
  estimatedTime: string;
  createdAt: string;
  warnings?: string[];
  guideData?: Record<string, unknown> | null;
}

/**
 * PDF Guides adapter — stores guide JSON and metadata ONLY (never PDF bytes).
 * "Download PDF again" regenerates via `/api/guides/[id]/download?mode=download`.
 */
export const pdfGuidesAdapter: HistoryAdapter<PdfGuideHistoryState, PdfGuideHistoryState> = {
  tool: "pdf-guides",
  label: "PDF Guides",
  shortLabel: "Guide",
  icon: "file-text",
  route: "/account/guides",
  schemaVersion: 1,
  externalSource: true,
  getItemRoute: (item) => `/account/guides?highlight=${encodeURIComponent(item.id)}`,
  makeTitle: (s) => s.title || "Untitled Guide",
  makeSummary: (s) => `${s.difficulty || "intermediate"} · ${s.estimatedTime || "Build guide"}`,
  makeThumbnail: () => null,
  serialize: (s) => ({
    guideId: s.guideId,
    title: s.title,
    difficulty: s.difficulty,
    estimatedTime: s.estimatedTime,
    createdAt: s.createdAt,
    warnings: s.warnings ?? [],
    guideData: s.guideData ?? null,
  }),
  restore: (p) => p,
  migrate: (old) => {
    const o = (old ?? {}) as Partial<PdfGuideHistoryState>;
    return {
      guideId: String(o.guideId ?? ""),
      title: String(o.title ?? "Untitled Guide"),
      difficulty: String(o.difficulty ?? "intermediate"),
      estimatedTime: String(o.estimatedTime ?? "N/A"),
      createdAt: String(o.createdAt ?? new Date().toISOString()),
      warnings: Array.isArray(o.warnings) ? o.warnings : [],
      guideData: o.guideData ?? null,
    };
  },
};
