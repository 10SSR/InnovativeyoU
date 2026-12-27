import type { HistoryAdapter } from "@/lib/history/types";

export interface BlockItemPayload {
  id: string;
  kind: "pin_high" | "pin_low" | "delay_ms" | "serial_print" | "servo_write";
  arg: string;
}

export interface BlocksHistoryState {
  title: string;
  blocks: BlockItemPayload[];
  lang: "arduino" | "micropython";
}

export const blocksAdapter: HistoryAdapter<BlocksHistoryState, BlocksHistoryState> = {
  tool: "blocks",
  label: "Blocks",
  shortLabel: "Blocks",
  icon: "blocks",
  route: "/workspace/tools/blocks",
  schemaVersion: 1,
  getItemRoute: (item) => `/workspace/tools/blocks?historyId=${encodeURIComponent(item.id)}`,
  makeTitle: (s) => s.title || `${s.lang === "micropython" ? "MicroPython" : "Arduino"} Blocks`,
  makeSummary: (s) => `${s.blocks.length} block${s.blocks.length === 1 ? "" : "s"} · ${s.lang}`,
  makeThumbnail: () => null,
  serialize: (s) => s,
  restore: (p) => p,
  migrate: (old) => {
    const o = (old ?? {}) as Partial<BlocksHistoryState>;
    return {
      title: String(o.title ?? "Blink sequence"),
      blocks: Array.isArray(o.blocks) ? o.blocks : [],
      lang: o.lang === "micropython" ? "micropython" : "arduino",
    };
  },
};
