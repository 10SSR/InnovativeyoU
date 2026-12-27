"use client";

import {
  Blocks,
  Box,
  ClipboardList,
  Cpu,
  FileText,
  Layers,
  Printer,
  Ruler,
  Sparkles,
} from "lucide-react";
import type { HistoryAdapter, HistoryToolId } from "@/lib/history/types";

const ICON_BY_TOOL: Record<HistoryToolId, HistoryAdapter["icon"]> = {
  "concept-studio": "box",
  "ask-iu": "sparkles",
  "pdf-guides": "file-text",
  "circuit-sim": "cpu",
  "pcb-studio": "layers",
  "print-prep": "printer",
  blocks: "blocks",
  "dxf-export": "ruler",
  report: "clipboard",
};

const LABEL_BY_TOOL: Record<HistoryToolId, string> = {
  "concept-studio": "Concept Studio",
  "ask-iu": "Ask IU",
  "pdf-guides": "PDF Guide",
  "circuit-sim": "Circuit Sim",
  "pcb-studio": "PCB Studio",
  "print-prep": "Print Prep",
  blocks: "Blocks",
  "dxf-export": "DXF Export",
  report: "Report",
};

export function getToolDisplayLabel(tool: HistoryToolId): string {
  return LABEL_BY_TOOL[tool] ?? tool;
}

export function HistoryToolIcon({
  tool,
  className = "h-4 w-4",
}: {
  tool: HistoryToolId;
  className?: string;
}) {
  const icon = ICON_BY_TOOL[tool];
  switch (icon) {
    case "box":
      return <Box className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "file-text":
      return <FileText className={className} />;
    case "cpu":
      return <Cpu className={className} />;
    case "layers":
      return <Layers className={className} />;
    case "printer":
      return <Printer className={className} />;
    case "blocks":
      return <Blocks className={className} />;
    case "ruler":
      return <Ruler className={className} />;
    case "clipboard":
      return <ClipboardList className={className} />;
  }
}
