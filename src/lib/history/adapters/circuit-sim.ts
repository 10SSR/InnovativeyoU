import type { HistoryAdapter } from "@/lib/history/types";
import type { CircuitCanvasState } from "@/lib/workspace/sim/canvas/types";
import { makeCircuitThumbnail } from "./thumbnails";

export const circuitSimAdapter: HistoryAdapter<CircuitCanvasState, CircuitCanvasState> = {
  tool: "circuit-sim",
  label: "Circuit Simulator",
  shortLabel: "Circuit",
  icon: "cpu",
  route: "/workspace/tools/circuit-sim",
  schemaVersion: 1,
  getItemRoute: (item) => `/workspace/tools/circuit-sim?historyId=${encodeURIComponent(item.id)}`,
  makeTitle: (state) => state.name || "Untitled Circuit",
  makeSummary: (state) =>
    `${state.parts?.length ?? 0} parts · ${state.wires?.length ?? 0} wires · ${state.board ?? "uno"}`,
  makeThumbnail: (state) => makeCircuitThumbnail(state),
  serialize: (state) => ({
    name: state.name,
    board: state.board,
    exampleId: state.exampleId,
    hexCode: state.hexCode,
    parts: state.parts,
    wires: state.wires,
  }),
  restore: (payload) => payload,
  migrate: (old) => {
    const o = (old ?? {}) as Partial<CircuitCanvasState>;
    return {
      name: String(o.name ?? "Untitled Circuit"),
      board: o.board ?? "uno",
      exampleId: typeof o.exampleId === "string" ? o.exampleId : null,
      hexCode: typeof o.hexCode === "string" ? o.hexCode : "",
      parts: Array.isArray(o.parts) ? o.parts : [],
      wires: Array.isArray(o.wires)
        ? o.wires.map((w) => ({
            ...w,
            bendPoints: Array.isArray(w.bendPoints) ? w.bendPoints : [],
          }))
        : [],
    };
  },
};
