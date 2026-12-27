import type { HistoryAdapter } from "@/lib/history/types";

export interface ReportHistoryState {
  title: string;
  objective: string;
  bomText: string;
  calcsText: string;
  testsText: string;
  lessonsText: string;
  viva: string | null;
}

export const reportAdapter: HistoryAdapter<ReportHistoryState, ReportHistoryState> = {
  tool: "report",
  label: "Report & Viva Prep",
  shortLabel: "Report",
  icon: "clipboard",
  route: "/workspace/tools/report",
  schemaVersion: 1,
  getItemRoute: (item) => `/workspace/tools/report?historyId=${encodeURIComponent(item.id)}`,
  makeTitle: (s) => s.title || "Untitled Report",
  makeSummary: (s) => (s.viva ? "Includes viva prep notes" : s.objective.slice(0, 80)),
  makeThumbnail: () => null,
  serialize: (s) => s,
  restore: (p) => p,
  migrate: (old) => {
    const o = (old ?? {}) as Partial<ReportHistoryState>;
    return {
      title: String(o.title ?? "Project Report"),
      objective: String(o.objective ?? ""),
      bomText: String(o.bomText ?? ""),
      calcsText: String(o.calcsText ?? ""),
      testsText: String(o.testsText ?? ""),
      lessonsText: String(o.lessonsText ?? ""),
      viva: typeof o.viva === "string" ? o.viva : null,
    };
  },
};
