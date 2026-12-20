"use client";

import { useMemo, useState } from "react";
import { Download, FileText, Cable } from "lucide-react";
import type { DesignCheckBomPart, DesignCheckConnection } from "@/lib/workspace/rules";
import { renderProjectWiringDiagram } from "@/lib/workspace/wiring-diagram";

export function WiringDiagramPanel({
  projectId,
  projectName,
  bomParts,
  connections,
}: {
  projectId: string;
  projectName: string;
  bomParts: DesignCheckBomPart[];
  connections: DesignCheckConnection[];
}) {
  const [selectedStep, setSelectedStep] = useState<number | "full">("full");
  const [exportingPdf, setExportingPdf] = useState(false);

  const diagram = useMemo(
    () => renderProjectWiringDiagram(projectName, bomParts, connections, selectedStep),
    [projectName, bomParts, connections, selectedStep]
  );

  const downloadSvg = () => {
    const blob = new Blob([diagram.svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectName.toLowerCase().replace(/\s+/g, "-")}-wiring.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadPng = () => {
    const svgBlob = new Blob([diagram.svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = diagram.scene.width * 2;
      canvas.height = diagram.scene.height * 2;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(2, 2);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return;
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement("a");
          a.href = pngUrl;
          a.download = `${projectName.toLowerCase().replace(/\s+/g, "-")}-wiring.png`;
          a.click();
          URL.revokeObjectURL(pngUrl);
        }, "image/png");
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const downloadWiringPdf = async () => {
    setExportingPdf(true);
    try {
      const res = await fetch(`/api/workspace/projects/${projectId}/wiring-pdf`, {
        method: "POST",
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${projectName.toLowerCase().replace(/\s+/g, "-")}-wiring-guide.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="ws-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2">
            <Cable className="h-4 w-4" />
            Blueprint &amp; Wiring Diagram
          </h3>
          <p className="text-[11px] text-[var(--ws-muted)]">
            Deterministic schematic rendered from your project&apos;s connections ({connections.length} wires).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedStep === "full" ? "full" : String(selectedStep)}
            onChange={(e) =>
              setSelectedStep(e.target.value === "full" ? "full" : Number(e.target.value))
            }
            data-testid="ws-wiring-step-select"
            aria-label="Select cumulative wiring step"
            className="ws-input text-xs w-48"
          >
            <option value="full">Complete Wiring Overview</option>
            {diagram.steps.map((s, idx) => (
              <option key={s.n} value={idx}>
                Step {s.n}: {s.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={downloadSvg}
            disabled={connections.length === 0}
            data-testid="ws-wiring-export-svg"
            className="ws-btn ws-btn--ghost text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            SVG
          </button>
          <button
            type="button"
            onClick={downloadPng}
            disabled={connections.length === 0}
            data-testid="ws-wiring-export-png"
            className="ws-btn ws-btn--ghost text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            PNG
          </button>
          <button
            type="button"
            onClick={downloadWiringPdf}
            disabled={connections.length === 0 || exportingPdf}
            data-testid="ws-wiring-export-pdf"
            className="ws-btn text-xs"
          >
            <FileText className="h-3.5 w-3.5" />
            {exportingPdf ? "Generating..." : "PDF Guide"}
          </button>
        </div>
      </section>

      {connections.length === 0 ? (
        <div className="ws-panel p-8 text-center text-xs text-[var(--ws-muted)]" data-testid="ws-wiring-empty">
          No wiring connections yet. Add connections in the Design Checks tab to generate your blueprint.
        </div>
      ) : (
        <div
          data-testid="ws-wiring-svg-container"
          className="ws-panel p-4 overflow-x-auto bg-[#0e1014]"
          dangerouslySetInnerHTML={{ __html: diagram.svg }}
        />
      )}
    </div>
  );
}
