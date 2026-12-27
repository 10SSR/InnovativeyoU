import type { HistoryAdapter } from "@/lib/history/types";
import { makeDxfPlateThumbnail } from "./thumbnails";

export interface DxfExportHistoryState {
  title: string;
  widthMm: number;
  heightMm: number;
  holeDiaMm: number;
  insetMm: number;
  kerfMm: number;
}

export const dxfExportAdapter: HistoryAdapter<DxfExportHistoryState, DxfExportHistoryState> = {
  tool: "dxf-export",
  label: "DXF Export",
  shortLabel: "DXF",
  icon: "ruler",
  route: "/workspace/tools/dxf-export",
  schemaVersion: 1,
  getItemRoute: (item) => `/workspace/tools/dxf-export?historyId=${encodeURIComponent(item.id)}`,
  makeTitle: (s) => s.title || `Plate ${s.widthMm}×${s.heightMm} mm`,
  makeSummary: (s) => `${s.widthMm}×${s.heightMm} mm · ${s.holeDiaMm} mm holes · kerf ${s.kerfMm}`,
  makeThumbnail: (s) => makeDxfPlateThumbnail(s.widthMm, s.heightMm, s.holeDiaMm, s.insetMm),
  serialize: (s) => s,
  restore: (p) => p,
  migrate: (old) => {
    const o = (old ?? {}) as Partial<DxfExportHistoryState>;
    return {
      title: String(o.title ?? "Chassis plate"),
      widthMm: Number(o.widthMm ?? 160),
      heightMm: Number(o.heightMm ?? 100),
      holeDiaMm: Number(o.holeDiaMm ?? 3.2),
      insetMm: Number(o.insetMm ?? 8),
      kerfMm: Number(o.kerfMm ?? 0.15),
    };
  },
};
