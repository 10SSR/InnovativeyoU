import * as THREE from "three";
import { CONCEPT_DRAWING_LABEL } from "./config";
import { buildSceneFromSpec, disposeDirectBuiltScene } from "./direct-assembler";
import { exportDxfDocument, type DxfLineEntity, type DxfTextEntity } from "./drawing-dxf";
import type { DesignSpec } from "./spec-schema";

export type CadViewName = "front" | "top" | "right" | "left" | "back" | "bottom" | "iso";
export type SheetSize = "A4" | "A3";
export type ScalePreset = "auto" | "1:1" | "1:2" | "1:5" | "1:10";

export interface ProjectedEdgeDrawingOptions {
  version?: number;
  dateLabel?: string;
  theme?: "light" | "dark";
  sheetSize?: SheetSize;
  scalePreset?: ScalePreset;
  showDimensions?: boolean;
  showHiddenLines?: boolean;
  showBalloons?: boolean;
  showCenterLines?: boolean;
  showSectionLine?: boolean;
  edgeAngleDeg?: number;
  archetypeId?: string;
  selectedPartId?: string | null;
}

interface Segment2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  depth: number;
  partId: string;
}

function projectPoint(p: THREE.Vector3, view: CadViewName): { u: number; v: number; d: number } {
  switch (view) {
    case "front":
      return { u: p.x, v: -p.y, d: p.z };
    case "back":
      return { u: -p.x, v: -p.y, d: -p.z };
    case "top":
      return { u: p.x, v: p.z, d: p.y };
    case "bottom":
      return { u: p.x, v: -p.z, d: -p.y };
    case "right":
      return { u: -p.z, v: -p.y, d: p.x };
    case "left":
      return { u: p.z, v: -p.y, d: -p.x };
    case "iso": {
      const cos30 = 0.8660254;
      const sin30 = 0.5;
      return { u: (p.x - p.z) * cos30, v: (p.x + p.z) * sin30 - p.y, d: p.x + p.z + p.y * 0.4 };
    }
  }
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}

export interface GeometryDrawingResult {
  svg: string;
  dxf: string;
  overallSizeMm: [number, number, number];
  scaleLabel: string;
  edgeCount: number;
}

/**
 * Projects real 3D mesh crease/feature edges (`EdgesGeometry`) into a CAD-grade
 * third-angle SVG engineering sheet AND a layered ASCII DXF export.
 */
export function renderGeometryDrawing(
  spec: DesignSpec,
  opts: ProjectedEdgeDrawingOptions = {}
): GeometryDrawingResult {
  const sheetSize = opts.sheetSize ?? "A3";
  const sheetW = sheetSize === "A3" ? 1400 : 1120;
  const sheetH = sheetSize === "A3" ? 960 : 790;
  const theme = opts.theme ?? "light";
  const showDim = opts.showDimensions ?? true;
  const showHidden = opts.showHiddenLines ?? true;
  const showCenter = opts.showCenterLines ?? true;
  const showBalloons = opts.showBalloons ?? true;
  const angleDeg = opts.edgeAngleDeg ?? 28;

  const pal =
    theme === "dark"
      ? { bg: "#0b0e14", border: "#475569", vis: "#f1f5f9", hid: "#64748b", ctr: "#e8b04a", dim: "#60a5fa", text: "#f8fafc", muted: "#94a3b8", fill: "rgba(255,255,255,0.03)" }
      : { bg: "#ffffff", border: "#0f172a", vis: "#0f172a", hid: "#64748b", ctr: "#b45309", dim: "#1d4ed8", text: "#0f172a", muted: "#475569", fill: "rgba(15,23,42,0.03)" };

  const built = buildSceneFromSpec(spec, { includeEdges: true, edgeAngleDeg: angleDeg });
  const bounds = built.report.bounds;
  const [totalW, totalH, totalD] = bounds.size;
  const center = new THREE.Vector3(...bounds.center);

  // Extract world-space crease edge segments from actual mesh geometries
  const worldSegments: Array<{ a: THREE.Vector3; b: THREE.Vector3; partId: string }> = [];
  built.rootGroup.updateMatrixWorld(true);
  for (const line of built.edgeGroups) {
    const pos = line.geometry.getAttribute("position");
    if (!pos) continue;
    const partId = String(line.userData?.partId ?? "");
    const m = line.matrixWorld;
    for (let i = 0; i + 1 < pos.count; i += 2) {
      const a = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m);
      const b = new THREE.Vector3(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)).applyMatrix4(m);
      worldSegments.push({ a, b, partId });
    }
  }

  // Sheet layout geometry
  const margin = 26;
  const titleH = 98;
  const usableW = sheetW - margin * 2;
  const usableH = sheetH - margin * 2 - titleH;
  const cellW = usableW / 2;
  const cellH = usableH / 2;

  const maxSpan = Math.max(totalW, totalH, totalD, 40);
  const autoScale = Math.min((cellW - 110) / maxSpan, (cellH - 96) / maxSpan);
  const presetMap: Record<ScalePreset, number> = {
    auto: autoScale,
    "1:1": 3.2,
    "1:2": 1.6,
    "1:5": 0.64,
    "1:10": 0.32,
  };
  const scale = presetMap[opts.scalePreset ?? "auto"] ?? autoScale;
  const scaleLabel =
    opts.scalePreset && opts.scalePreset !== "auto"
      ? opts.scalePreset
      : scale >= 1
        ? `${fmt(scale)}:1`
        : `1:${fmt(1 / scale)}`;

  const svgParts: string[] = [];
  const dxfLines: DxfLineEntity[] = [];
  const dxfTexts: DxfTextEntity[] = [];

  svgParts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheetW} ${sheetH}" width="${sheetW}" height="${sheetH}" data-studio-drawing="v2-geometry" data-overall-w="${Math.round(totalW)}" data-overall-h="${Math.round(totalH)}" data-overall-d="${Math.round(totalD)}" role="img" aria-label="${esc(spec.title)} CAD drawing">`
  );
  svgParts.push(`<defs>
    <marker id="cad-arrow" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 2 L 6 4 L 1 6 z" fill="${pal.dim}" />
    </marker>
  </defs>`);
  svgParts.push(`<rect x="0" y="0" width="${sheetW}" height="${sheetH}" fill="${pal.bg}" />`);
  svgParts.push(`<rect x="${margin}" y="${margin}" width="${usableW}" height="${sheetH - margin * 2}" fill="none" stroke="${pal.border}" stroke-width="1.8" />`);

  // Sheet zone marks (A-D vertically, 1-4 horizontally)
  const cols = ["1", "2", "3", "4"];
  const rows = ["A", "B", "C", "D"];
  for (let i = 0; i < 4; i++) {
    svgParts.push(`<text x="${fmt(margin + (usableW / 4) * (i + 0.5))}" y="${margin - 7}" fill="${pal.muted}" font-size="10" font-family="ui-monospace, monospace" text-anchor="middle">${cols[i]}</text>`);
    svgParts.push(`<text x="${margin - 11}" y="${fmt(margin + (usableH / 4) * (i + 0.5) + 4)}" fill="${pal.muted}" font-size="10" font-family="ui-monospace, monospace" text-anchor="middle">${rows[i]}</text>`);
  }

  // Cell dividers
  svgParts.push(`<line x1="${fmt(margin + cellW)}" y1="${margin}" x2="${fmt(margin + cellW)}" y2="${fmt(margin + usableH)}" stroke="${pal.border}" stroke-width="0.7" stroke-opacity="0.35" />`);
  svgParts.push(`<line x1="${margin}" y1="${fmt(margin + cellH)}" x2="${fmt(margin + usableW)}" y2="${fmt(margin + cellH)}" stroke="${pal.border}" stroke-width="0.7" stroke-opacity="0.35" />`);

  // Part depth bounds for simple deterministic hidden-line tagging
  const renderView = (view: CadViewName, label: string, cxCell: number, cyCell: number, viewScale: number, exportDxfOffset?: [number, number]) => {
    const ox = cxCell + cellW / 2;
    const oy = cyCell + cellH / 2 + 6;
    const cp = projectPoint(center, view);

    const projected: Segment2D[] = [];
    let minD = Infinity;
    let maxD = -Infinity;
    for (const seg of worldSegments) {
      const pa = projectPoint(seg.a, view);
      const pb = projectPoint(seg.b, view);
      const d = (pa.d + pb.d) / 2;
      minD = Math.min(minD, d);
      maxD = Math.max(maxD, d);
      projected.push({
        x1: ox + (pa.u - cp.u) * viewScale,
        y1: oy + (pa.v - cp.v) * viewScale,
        x2: ox + (pb.u - cp.u) * viewScale,
        y2: oy + (pb.v - cp.v) * viewScale,
        depth: d,
        partId: seg.partId,
      });
    }
    const midDepth = Number.isFinite(minD) ? minD + (maxD - minD) * 0.32 : 0;

    projected.sort((a, b) => a.depth - b.depth);
    svgParts.push(`<g data-view="${view}">`);
    svgParts.push(`<text x="${fmt(cxCell + 14)}" y="${fmt(cyCell + 22)}" fill="${pal.muted}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" font-weight="600" letter-spacing="0.08em">${label}</text>`);

    if (exportDxfOffset) {
      dxfTexts.push({ layer: "TEXT", x: exportDxfOffset[0], y: exportDxfOffset[1] + totalH * 0.65 + 16, height: 6, text: label });
    }

    for (const s of projected) {
      if (Math.hypot(s.x2 - s.x1, s.y2 - s.y1) < 0.4) continue;
      const isHidden = view !== "iso" && s.depth < midDepth;
      if (isHidden && !showHidden) continue;

      const selected = opts.selectedPartId && s.partId === opts.selectedPartId;
      const stroke = selected ? "#e8b04a" : isHidden ? pal.hid : pal.vis;
      const sw = selected ? 1.8 : isHidden ? 0.65 : 1.05;
      const dash = isHidden ? ' stroke-dasharray="4 3"' : "";
      svgParts.push(
        `<line x1="${fmt(s.x1)}" y1="${fmt(s.y1)}" x2="${fmt(s.x2)}" y2="${fmt(s.y2)}" stroke="${stroke}" stroke-width="${sw}"${dash} />`
      );
      if (exportDxfOffset) {
        dxfLines.push({
          layer: isHidden ? "HIDDEN" : "VISIBLE",
          x1: exportDxfOffset[0] + (s.x1 - ox) / viewScale,
          y1: exportDxfOffset[1] - (s.y1 - oy) / viewScale,
          x2: exportDxfOffset[0] + (s.x2 - ox) / viewScale,
          y2: exportDxfOffset[1] - (s.y2 - oy) / viewScale,
        });
      }
    }

    // Center lines on orthographic views
    if (showCenter && view !== "iso") {
      const spanU = ((view === "right" || view === "left" ? totalD : totalW) * viewScale) / 2 + 12;
      const spanV = ((view === "top" || view === "bottom" ? totalD : totalH) * viewScale) / 2 + 12;
      svgParts.push(`<line x1="${fmt(ox - spanU)}" y1="${fmt(oy)}" x2="${fmt(ox + spanU)}" y2="${fmt(oy)}" stroke="${pal.ctr}" stroke-width="0.7" stroke-dasharray="8 3 2 3" />`);
      svgParts.push(`<line x1="${fmt(ox)}" y1="${fmt(oy - spanV)}" x2="${fmt(ox)}" y2="${fmt(oy + spanV)}" stroke="${pal.ctr}" stroke-width="0.7" stroke-dasharray="8 3 2 3" />`);
    }

    // Overall dimensions matching 3D bounding box exactly
    if (showDim && view !== "iso") {
      const spanW = (view === "right" || view === "left" ? totalD : totalW) * viewScale;
      const spanH = (view === "top" || view === "bottom" ? totalD : totalH) * viewScale;
      const dimWVal = view === "right" || view === "left" ? totalD : totalW;
      const dimHVal = view === "top" || view === "bottom" ? totalD : totalH;
      const left = ox - spanW / 2;
      const right = ox + spanW / 2;
      const top = oy - spanH / 2;
      const bottom = oy + spanH / 2;

      svgParts.push(`<g class="cad-dim">
        <line x1="${fmt(left)}" y1="${fmt(bottom + 24)}" x2="${fmt(right)}" y2="${fmt(bottom + 24)}" stroke="${pal.dim}" stroke-width="0.9" marker-start="url(#cad-arrow)" marker-end="url(#cad-arrow)" />
        <text x="${fmt(ox)}" y="${fmt(bottom + 18)}" fill="${pal.dim}" font-family="ui-monospace, monospace" font-size="10" text-anchor="middle">≈ ${Math.round(dimWVal)} mm</text>
        <line x1="${fmt(left - 24)}" y1="${fmt(top)}" x2="${fmt(left - 24)}" y2="${fmt(bottom)}" stroke="${pal.dim}" stroke-width="0.9" marker-start="url(#cad-arrow)" marker-end="url(#cad-arrow)" />
        <text x="${fmt(left - 34)}" y="${fmt(oy)}" fill="${pal.dim}" font-family="ui-monospace, monospace" font-size="10" text-anchor="middle" transform="rotate(-90 ${fmt(left - 34)} ${fmt(oy)})">≈ ${Math.round(dimHVal)} mm</text>
      </g>`);

      if (exportDxfOffset) {
        dxfTexts.push({ layer: "DIMENSION", x: exportDxfOffset[0], y: exportDxfOffset[1] - dimHVal / 2 - 18, height: 5, text: `≈ ${Math.round(dimWVal)} mm` });
      }
    }

    // Numbered callout balloons on Top view
    if (showBalloons && view === "top") {
      spec.parts.slice(0, 14).forEach((part, idx) => {
        const pt = projectPoint(new THREE.Vector3(...part.position), "top");
        const bx = ox + (pt.u - cp.u) * viewScale + 12;
        const by = oy + (pt.v - cp.v) * viewScale - 12;
        svgParts.push(`<g data-part-id="${esc(part.id)}">
          <circle cx="${fmt(bx)}" cy="${fmt(by)}" r="8.5" fill="${pal.bg}" stroke="${pal.vis}" stroke-width="1" />
          <text x="${fmt(bx)}" y="${fmt(by + 3)}" fill="${pal.text}" font-size="8.5" font-family="ui-monospace, monospace" font-weight="600" text-anchor="middle">${idx + 1}</text>
        </g>`);
      });
    }

    svgParts.push(`</g>`);
  };

  renderView("top", "TOP VIEW", margin, margin, scale, [0, totalD + 80]);
  renderView("front", "FRONT VIEW", margin, margin + cellH, scale, [0, 0]);
  renderView("right", "RIGHT SIDE VIEW", margin + cellW, margin + cellH, scale, [totalW + 80, 0]);
  renderView("iso", "ISOMETRIC VIEW", margin + cellW, margin, scale * 0.72);

  // Title block with third-angle projection symbol
  const tbY = margin + usableH;
  svgParts.push(`<g data-title-block="true">`);
  svgParts.push(`<rect x="${margin}" y="${fmt(tbY)}" width="${usableW}" height="${titleH}" fill="${pal.fill}" stroke="${pal.border}" stroke-width="1.5" />`);
  svgParts.push(`<line x1="${fmt(margin + usableW * 0.56)}" y1="${fmt(tbY)}" x2="${fmt(margin + usableW * 0.56)}" y2="${fmt(tbY + titleH)}" stroke="${pal.border}" stroke-width="1" />`);
  svgParts.push(`<line x1="${fmt(margin + usableW * 0.78)}" y1="${fmt(tbY)}" x2="${fmt(margin + usableW * 0.78)}" y2="${fmt(tbY + titleH)}" stroke="${pal.border}" stroke-width="1" />`);
  svgParts.push(`<line x1="${fmt(margin + usableW * 0.56)}" y1="${fmt(tbY + titleH / 2)}" x2="${fmt(margin + usableW)}" y2="${fmt(tbY + titleH / 2)}" stroke="${pal.border}" stroke-width="0.8" />`);

  svgParts.push(`<text x="${margin + 18}" y="${fmt(tbY + 34)}" fill="${pal.text}" font-size="18" font-weight="700" font-family="ui-sans-serif, system-ui, sans-serif">${esc(spec.title)}</text>`);
  svgParts.push(`<text x="${margin + 18}" y="${fmt(tbY + 56)}" fill="${pal.muted}" font-size="11" font-family="ui-sans-serif, system-ui, sans-serif">${esc(CONCEPT_DRAWING_LABEL)}  ·  Third-angle projection  ·  ${sheetSize}</text>`);
  svgParts.push(`<text x="${margin + 18}" y="${fmt(tbY + 76)}" fill="${pal.muted}" font-size="10" font-family="ui-monospace, monospace">OVERALL ≈ ${Math.round(totalW)} × ${Math.round(totalH)} × ${Math.round(totalD)} mm  ·  ${spec.parts.length} parts  ·  ${worldSegments.length} projected edges</text>`);

  // Third-angle projection symbol (truncated cone + concentric circles)
  const symX = margin + usableW * 0.56 - 58;
  const symY = tbY + titleH / 2;
  svgParts.push(`<g transform="translate(${fmt(symX)}, ${fmt(symY)})" stroke="${pal.vis}" fill="none" stroke-width="1.1">
    <polygon points="-24,-6 -6,-12 -6,12 -24,6" />
    <circle cx="14" cy="0" r="11" />
    <circle cx="14" cy="0" r="5" />
    <line x1="-29" y1="0" x2="29" y2="0" stroke="${pal.ctr}" stroke-width="0.6" stroke-dasharray="5 2 1 2" />
  </g>`);

  const c1x = margin + usableW * 0.56 + 14;
  const c2x = margin + usableW * 0.78 + 14;
  svgParts.push(`<text x="${fmt(c1x)}" y="${fmt(tbY + 18)}" fill="${pal.muted}" font-size="9.5" font-family="ui-sans-serif">VERSION</text>`);
  svgParts.push(`<text x="${fmt(c1x)}" y="${fmt(tbY + 37)}" fill="${pal.text}" font-size="13" font-weight="600" font-family="ui-monospace, monospace">v${opts.version ?? 1}</text>`);
  svgParts.push(`<text x="${fmt(c2x)}" y="${fmt(tbY + 18)}" fill="${pal.muted}" font-size="9.5" font-family="ui-sans-serif">SCALE (APPROX.)</text>`);
  svgParts.push(`<text x="${fmt(c2x)}" y="${fmt(tbY + 37)}" fill="${pal.text}" font-size="13" font-weight="600" font-family="ui-monospace, monospace">${esc(scaleLabel)}</text>`);
  svgParts.push(`<text x="${fmt(c1x)}" y="${fmt(tbY + 66)}" fill="${pal.muted}" font-size="9.5" font-family="ui-sans-serif">DATE</text>`);
  svgParts.push(`<text x="${fmt(c1x)}" y="${fmt(tbY + 84)}" fill="${pal.text}" font-size="12" font-family="ui-monospace, monospace">${esc(opts.dateLabel ?? "Concept")}</text>`);
  svgParts.push(`<text x="${fmt(c2x)}" y="${fmt(tbY + 66)}" fill="${pal.muted}" font-size="9.5" font-family="ui-sans-serif">DRAWN BY</text>`);
  svgParts.push(`<text x="${fmt(c2x)}" y="${fmt(tbY + 84)}" fill="${pal.text}" font-size="12" font-family="ui-sans-serif">InnovativeyoU Studio</text>`);
  svgParts.push(`</g>`);

  svgParts.push(`</svg>`);

  disposeDirectBuiltScene(built);

  const dxf = exportDxfDocument({ lines: dxfLines, texts: dxfTexts });

  return {
    svg: svgParts.join("\n"),
    dxf,
    overallSizeMm: [totalW, totalH, totalD],
    scaleLabel,
    edgeCount: worldSegments.length,
  };
}
