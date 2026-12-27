import type { HistoryAdapter } from "@/lib/history/types";
import { createEmptyProject, migratePcbProject, type PcbStudioProject } from "@/lib/pcb/types";
import type { UnitMode } from "@/lib/pcb/units";
import { makePcbThumbnail } from "./thumbnails";

export interface PcbHistoryState {
  project: PcbStudioProject;
  activeTab: "schematic" | "pcb" | "gerber" | "3d";
  unit: UnitMode;
  gridMm: number;
}

export const pcbStudioAdapter: HistoryAdapter<PcbHistoryState, PcbHistoryState> = {
  tool: "pcb-studio",
  label: "PCB Studio",
  shortLabel: "PCB",
  icon: "layers",
  route: "/workspace/tools/pcb-viewer",
  schemaVersion: 1,
  getItemRoute: (item) => `/workspace/tools/pcb-viewer?historyId=${encodeURIComponent(item.id)}`,
  makeTitle: (state) => state.project?.name || "Untitled Board",
  makeSummary: (state) => {
    const segs = state.project?.pcb?.outline ?? [];
    let minX = 0;
    let minY = 0;
    let maxX = 0;
    let maxY = 0;
    if (segs.length > 0) {
      minX = Infinity;
      minY = Infinity;
      maxX = -Infinity;
      maxY = -Infinity;
      for (const s of segs) {
        minX = Math.min(minX, s.x1, s.x2);
        minY = Math.min(minY, s.y1, s.y2);
        maxX = Math.max(maxX, s.x1, s.x2);
        maxY = Math.max(maxY, s.y1, s.y2);
      }
    }
    const w = Math.max(0, maxX - minX);
    const h = Math.max(0, maxY - minY);
    const fpCount = state.project?.pcb?.footprints?.length ?? 0;
    return `${w > 0 ? `${Math.round(w)}×${Math.round(h)} mm · ` : ""}${fpCount} parts`;
  },
  makeThumbnail: (state) => makePcbThumbnail(state.project),
  serialize: (state) => ({
    project: state.project,
    activeTab: state.activeTab,
    unit: state.unit,
    gridMm: state.gridMm,
  }),
  restore: (payload) => payload,
  migrate: (old) => {
    const o = (old ?? {}) as Partial<PcbHistoryState> & Partial<PcbStudioProject>;
    const rawProject = o.project ?? (o.pcb ? (o as PcbStudioProject) : createEmptyProject("Untitled Board"));
    const migrated = migratePcbProject(rawProject);
    return {
      project: migrated,
      activeTab:
        o.activeTab === "schematic" || o.activeTab === "pcb" || o.activeTab === "3d"
          ? o.activeTab
          : "gerber",
      unit: o.unit === "mil" ? "mil" : "mm",
      gridMm: typeof o.gridMm === "number" ? o.gridMm : 1.27,
    };
  },
};
