"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { MiniToolFrame } from "./tool-frame";

export function DxfExportClient() {
  const [widthMm, setWidthMm] = useState(160);
  const [heightMm, setHeightMm] = useState(100);
  const [holeDiaMm, setHoleDiaMm] = useState(3.2);
  const [insetMm, setInsetMm] = useState(8);
  const [kerfMm, setKerfMm] = useState(0.15);

  const effW = widthMm + kerfMm;
  const effH = heightMm + kerfMm;
  const effR = Math.max(0.5, (holeDiaMm - kerfMm) / 2);

  const holes = useMemo(
    () => [
      [insetMm, insetMm],
      [widthMm - insetMm, insetMm],
      [widthMm - insetMm, heightMm - insetMm],
      [insetMm, heightMm - insetMm],
    ],
    [widthMm, heightMm, insetMm]
  );

  const svgMarkup = useMemo(
    () =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthMm} ${heightMm}" width="${widthMm}mm" height="${heightMm}mm">
  <rect x="0" y="0" width="${widthMm}" height="${heightMm}" fill="none" stroke="#000" stroke-width="0.2" />
  ${holes.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="${effR.toFixed(2)}" fill="none" stroke="#000" stroke-width="0.2" />`).join("\n  ")}
</svg>`,
    [widthMm, heightMm, holes, effR]
  );

  const buildDxf = () => {
    const lines: string[] = [
      "0", "SECTION", "2", "ENTITIES",
      // Outer rectangle as 4 LINE entities (mm)
      "0", "LINE", "8", "0", "10", "0", "20", "0", "11", String(effW), "21", "0",
      "0", "LINE", "8", "0", "10", String(effW), "20", "0", "11", String(effW), "21", String(effH),
      "0", "LINE", "8", "0", "10", String(effW), "20", String(effH), "11", "0", "21", String(effH),
      "0", "LINE", "8", "0", "10", "0", "20", String(effH), "11", "0", "21", "0",
    ];
    for (const [cx, cy] of holes) {
      lines.push("0", "CIRCLE", "8", "0", "10", String(cx), "20", String(cy), "40", effR.toFixed(3));
    }
    lines.push("0", "ENDSEC", "0", "EOF");
    return lines.join("\n");
  };

  const download = (content: string, ext: "svg" | "dxf", mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chassis-plate-${widthMm}x${heightMm}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <MiniToolFrame
      toolKey="dxf-export"
      title="DXF / SVG Laser Export"
      honestNote="Check kerf and hole tolerances on a scrap test cut before production."
      mobileSupport="Works on phone"
      toolbarExtras={
        <>
          <button
            type="button"
            data-testid="mini-dxf-export-dxf"
            onClick={() => download(buildDxf(), "dxf", "application/dxf")}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-fg"
          >
            <Download className="h-3.5 w-3.5" /> DXF
          </button>
          <button
            type="button"
            data-testid="mini-dxf-export-svg"
            onClick={() => download(svgMarkup, "svg", "image/svg+xml")}
            className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted/10"
          >
            <Download className="h-3.5 w-3.5" /> SVG
          </button>
        </>
      }
      rightPanel={
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-3 text-xs">
          <div className="font-semibold">Plate Parameters (mm)</div>
          {[
            { label: "Width", val: widthMm, set: setWidthMm },
            { label: "Height", val: heightMm, set: setHeightMm },
            { label: "Hole diameter", val: holeDiaMm, set: setHoleDiaMm },
            { label: "Hole inset", val: insetMm, set: setInsetMm },
            { label: "Laser kerf comp.", val: kerfMm, set: setKerfMm },
          ].map((f) => (
            <label key={f.label} className="block space-y-1">
              <span className="text-muted">{f.label} (mm)</span>
              <input
                type="number"
                step={0.1}
                value={f.val}
                onChange={(e) => f.set(Number(e.target.value))}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono"
              />
            </label>
          ))}
        </div>
      }
      howItWorks={["Generates parametric rectangular plates with 4 corner mounting holes and kerf compensation in mm."]}
      whatItCantDo={["Does not export multi-part nested sheets or complex Bezier contours yet."]}
    >
      <div className="rounded-2xl border border-border bg-surface p-5 flex items-center justify-center">
        <div className="w-full max-w-[540px] rounded-xl border border-border bg-white p-4 [&>svg]:w-full [&>svg]:h-auto" dangerouslySetInnerHTML={{ __html: svgMarkup }} />
      </div>
    </MiniToolFrame>
  );
}
