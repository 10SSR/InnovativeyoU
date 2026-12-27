import type { HistoryAdapter } from "@/lib/history/types";

export interface PrintPrepModelParams {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  filletMm: number;
  wallMm: number;
  mode: "solid" | "enclosure";
}

export interface PrintPrepHistoryState {
  title: string;
  params: PrintPrepModelParams;
  selectedBoardId: string;
  bedId: string;
  layerHeight: number;
  infillPct: number;
}

export const printPrepAdapter: HistoryAdapter<PrintPrepHistoryState, PrintPrepHistoryState> = {
  tool: "print-prep",
  label: "Print Prep",
  shortLabel: "Print",
  icon: "printer",
  route: "/workspace/tools/print-prep",
  schemaVersion: 1,
  getItemRoute: (item) => `/workspace/tools/print-prep?historyId=${encodeURIComponent(item.id)}`,
  makeTitle: (s) =>
    s.title || `${s.params.mode === "enclosure" ? "Enclosure" : "Part"} ${s.params.widthMm}×${s.params.depthMm} mm`,
  makeSummary: (s) =>
    `${s.params.widthMm}×${s.params.depthMm}×${s.params.heightMm} mm · ${s.layerHeight} mm layer · ${s.infillPct}% infill`,
  makeThumbnail: () => null,
  serialize: (s) => s,
  restore: (p) => p,
  migrate: (old) => {
    const o = (old ?? {}) as Partial<PrintPrepHistoryState>;
    return {
      title: String(o.title ?? "Enclosure draft"),
      params: {
        widthMm: Number(o.params?.widthMm ?? 60),
        depthMm: Number(o.params?.depthMm ?? 45),
        heightMm: Number(o.params?.heightMm ?? 22),
        filletMm: Number(o.params?.filletMm ?? 3),
        wallMm: Number(o.params?.wallMm ?? 2.4),
        mode: o.params?.mode === "enclosure" ? "enclosure" : "solid",
      },
      selectedBoardId: String(o.selectedBoardId ?? "uno"),
      bedId: String(o.bedId ?? "ender3"),
      layerHeight: Number(o.layerHeight ?? 0.2),
      infillPct: Number(o.infillPct ?? 20),
    };
  },
};
