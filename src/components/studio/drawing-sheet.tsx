"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  FileCode2,
  FileText,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Ruler,
} from "lucide-react";
import {
  renderGeometryDrawing,
  type ScalePreset,
  type SheetSize,
} from "@/lib/studio/drawing-engine-3d";
import { CONCEPT_DRAWING_LABEL } from "@/lib/studio/config";
import type { DesignSpec } from "@/lib/studio/spec-schema";
import { toast } from "@/components/ui/toast";

interface DrawingSheetProps {
  spec: DesignSpec;
  version: number;
  selectedPartId?: string | null;
  onSelectPart?: (partId: string) => void;
  theme?: "light" | "dark";
}

export function StudioDrawingSheet({
  spec,
  version,
  selectedPartId = null,
  onSelectPart,
  theme = "dark",
}: DrawingSheetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const [sheetSize, setSheetSize] = useState<SheetSize>("A3");
  const [scalePreset, setScalePreset] = useState<ScalePreset>("auto");
  const [showDimensions, setShowDimensions] = useState(true);
  const [showHiddenLines, setShowHiddenLines] = useState(true);
  const [showCenterLines, setShowCenterLines] = useState(true);
  const [showBalloons, setShowBalloons] = useState(true);

  // Avoid calling new Date() during SSR prerender (Next.js 16 / hydration-safe)
  const [dateLabel, setDateLabel] = useState<string>("Concept");
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setDateLabel(new Date().toISOString().slice(0, 10));
    });
    return () => {
      active = false;
    };
  }, []);

  const drawing = useMemo(
    () =>
      renderGeometryDrawing(spec, {
        version,
        dateLabel,
        theme,
        sheetSize,
        scalePreset,
        showDimensions,
        showHiddenLines,
        showCenterLines,
        showBalloons,
        selectedPartId,
      }),
    [
      spec,
      version,
      dateLabel,
      theme,
      sheetSize,
      scalePreset,
      showDimensions,
      showHiddenLines,
      showCenterLines,
      showBalloons,
      selectedPartId,
    ]
  );

  const fileBase = `${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "concept"}-v${version}`;

  const handleExportSvg = () => {
    const light = renderGeometryDrawing(spec, {
      version,
      dateLabel,
      theme: "light",
      sheetSize,
      scalePreset,
      showDimensions,
      showHiddenLines,
      showCenterLines,
      showBalloons,
      selectedPartId: null,
    });
    const blob = new Blob([light.svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileBase}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportDxf = () => {
    const blob = new Blob([drawing.dxf], { type: "application/dxf;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileBase}.dxf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    try {
      const { jsPDF } = await import("jspdf");
      const light = renderGeometryDrawing(spec, {
        version,
        dateLabel,
        theme: "light",
        sheetSize,
        scalePreset,
        showDimensions,
        showHiddenLines,
        showCenterLines,
        showBalloons,
        selectedPartId: null,
      });
      const svgBlob = new Blob([light.svg], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = 2400;
          canvas.height = sheetSize === "A3" ? 1646 : 1693;
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Canvas unavailable");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          // Compressed JPEG keeps single-page drawing PDFs ~350 KB instead of ~12 MB
          const jpegData = canvas.toDataURL("image/jpeg", 0.92);
          const doc = new jsPDF({
            orientation: "landscape",
            unit: "mm",
            format: sheetSize.toLowerCase() as "a3" | "a4",
          });
          const wMm = sheetSize === "A3" ? 408 : 285;
          const hMm = sheetSize === "A3" ? 280 : 195;
          doc.addImage(jpegData, "JPEG", 6, 6, wMm, hMm);
          doc.save(`${fileBase}.pdf`);
          toast(`Exported ${fileBase}.pdf`, { type: "success" });
        } catch {
          toast("Could not export PDF drawing. Try SVG or DXF instead.", { type: "error" });
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        toast("Could not render drawing image for PDF export. Try SVG or DXF.", { type: "error" });
      };
      img.src = url;
    } catch {
      toast("Could not export PDF drawing right now.", { type: "error" });
    }
  };

  const handleSvgClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onSelectPart) return;
    const target = (e.target as HTMLElement).closest("[data-part-id]");
    const partId = target?.getAttribute("data-part-id");
    if (partId) onSelectPart(partId);
  };

  return (
    <div
      className="flex flex-col rounded-2xl border border-border bg-surface overflow-hidden"
      data-testid="studio-drawing-panel"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Sheet size"
            data-testid="studio-drawing-sheet-size"
            data-feature-id="studio.drawing.sheet-size"
            value={sheetSize}
            onChange={(e) => setSheetSize(e.target.value as SheetSize)}
            className="rounded-full border border-border bg-background px-2.5 py-1 text-xs"
          >
            <option value="A3">A3</option>
            <option value="A4">A4</option>
          </select>
          <select
            aria-label="Drawing scale"
            data-testid="studio-drawing-scale"
            data-feature-id="studio.drawing.scale"
            value={scalePreset}
            onChange={(e) => setScalePreset(e.target.value as ScalePreset)}
            className="rounded-full border border-border bg-background px-2.5 py-1 text-xs"
          >
            <option value="auto">Auto-fit</option>
            <option value="1:1">1:1</option>
            <option value="1:2">1:2</option>
            <option value="1:5">1:5</option>
            <option value="1:10">1:10</option>
          </select>
          <button
            type="button"
            data-testid="studio-drawing-toggle-dimensions"
            data-feature-id="studio.drawing.dims"
            onClick={() => setShowDimensions((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 border ${
              showDimensions ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted"
            }`}
          >
            <Ruler className="h-3 w-3" /> Dims
          </button>
          <button
            type="button"
            data-testid="studio-drawing-toggle-hidden"
            data-feature-id="studio.drawing.hidden"
            onClick={() => setShowHiddenLines((v) => !v)}
            className={`rounded-full px-2.5 py-1 border ${
              showHiddenLines ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted"
            }`}
          >
            Hidden
          </button>
          <button
            type="button"
            data-testid="studio-drawing-toggle-center"
            data-feature-id="studio.drawing.center"
            onClick={() => setShowCenterLines((v) => !v)}
            className={`rounded-full px-2.5 py-1 border ${
              showCenterLines ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted"
            }`}
          >
            Centre
          </button>
          <button
            type="button"
            data-testid="studio-drawing-toggle-balloons"
            data-feature-id="studio.drawing.balloons"
            onClick={() => setShowBalloons((v) => !v)}
            className={`rounded-full px-2.5 py-1 border ${
              showBalloons ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted"
            }`}
          >
            Balloons
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            aria-label="Zoom out"
            data-testid="studio-drawing-zoom-out"
            data-feature-id="studio.drawing.zoom-out"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
            className="rounded-full border border-border p-1.5 hover:bg-muted/10"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="w-10 text-center font-mono text-[11px]">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            aria-label="Zoom in"
            data-testid="studio-drawing-zoom-in"
            data-feature-id="studio.drawing.zoom-in"
            onClick={() => setZoom((z) => Math.min(2.8, Number((z + 0.15).toFixed(2))))}
            className="rounded-full border border-border p-1.5 hover:bg-muted/10"
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            type="button"
            aria-label="Reset view"
            data-testid="studio-drawing-reset"
            data-feature-id="studio.drawing.reset"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="rounded-full border border-border p-1.5 hover:bg-muted/10"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
          <button
            type="button"
            data-testid="studio-drawing-export-svg"
            data-feature-id="studio.drawing.export-svg"
            onClick={handleExportSvg}
            className="ml-1 inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-muted/10"
          >
            <Download className="h-3 w-3" /> SVG
          </button>
          <button
            type="button"
            data-testid="studio-drawing-export-dxf"
            data-feature-id="studio.drawing.export-dxf"
            onClick={handleExportDxf}
            className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-muted/10"
          >
            <FileCode2 className="h-3 w-3" /> DXF
          </button>
          <button
            type="button"
            data-testid="studio-drawing-export-pdf"
            data-feature-id="studio.drawing.export-pdf"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-muted/10"
          >
            <FileText className="h-3 w-3" /> PDF
          </button>
        </div>
      </div>

      {/* Interactive pan/zoom canvas */}
      <div
        ref={containerRef}
        className={`relative h-[480px] sm:h-[560px] overflow-hidden select-none ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
        onPointerDown={(e) => {
          setDragging(true);
          dragOrigin.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
        }}
        onPointerMove={(e) => {
          if (!dragging || !dragOrigin.current) return;
          setPan({
            x: dragOrigin.current.px + (e.clientX - dragOrigin.current.x),
            y: dragOrigin.current.py + (e.clientY - dragOrigin.current.y),
          });
        }}
        onPointerUp={() => {
          setDragging(false);
          dragOrigin.current = null;
        }}
        onPointerLeave={() => {
          setDragging(false);
          dragOrigin.current = null;
        }}
        onClick={handleSvgClick}
      >
        <div
          className="flex h-full w-full items-center justify-center transition-transform duration-75"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
        >
          <div
            className="w-full max-w-[1400px] [&>svg]:h-auto [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: drawing.svg }}
          />
        </div>
        <div className="pointer-events-none absolute bottom-2 left-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/90 px-2.5 py-1 text-[10px] text-muted">
          <Maximize2 className="h-3 w-3" />
          {CONCEPT_DRAWING_LABEL} · {drawing.edgeCount} projected edges · {sheetSize} ({drawing.scaleLabel})
        </div>
      </div>
    </div>
  );
}
