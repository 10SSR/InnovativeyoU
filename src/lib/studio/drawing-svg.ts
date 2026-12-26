import { CONCEPT_DRAWING_LABEL } from "./config";
import { getPartDefinition } from "./parts";
import { getSilhouetteForKey } from "./parts/silhouettes";
import type { SilhouetteShape } from "./parts/types";
import {
  CONNECTION_TYPE_META,
  getSpecBounds,
  type ConnectionType,
  type DesignSpec,
  type SpecPart,
} from "./spec-schema";

export interface DrawingRenderOptions {
  version?: number;
  dateLabel?: string;
  theme?: "light" | "dark";
  showFront?: boolean;
  showTop?: boolean;
  showSide?: boolean;
  showIso?: boolean;
  showDimensions?: boolean;
  showPartSizes?: boolean;
  showHiddenLines?: boolean;
  showGrid?: boolean;
  showBalloons?: boolean;
  selectedPartId?: string | null;
  width?: number;
  height?: number;
}

const SHEET_W = 1200;
const SHEET_H = 820;

function esc(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}

function getPalette(theme: "light" | "dark") {
  if (theme === "dark") {
    return {
      bg: "#0b0e14",
      border: "#334155",
      grid: "rgba(148,163,184,0.12)",
      line: "#f1f5f9",
      hidden: "#94a3b8",
      center: "#e8b04a",
      dim: "#60a5fa",
      text: "#f8fafc",
      muted: "#94a3b8",
      accent: "#e8b04a",
      fill: "rgba(241,245,249,0.06)",
      fillSelected: "rgba(232,176,74,0.22)",
      balloonBg: "#0f172a",
    };
  }
  return {
    bg: "#ffffff",
    border: "#1e293b",
    grid: "rgba(15,23,42,0.06)",
    line: "#0f172a",
    hidden: "#64748b",
    center: "#b45309",
    dim: "#1d4ed8",
    text: "#0f172a",
    muted: "#475569",
    accent: "#1d4ed8",
    fill: "rgba(15,23,42,0.04)",
    fillSelected: "rgba(29,78,216,0.15)",
    balloonBg: "#ffffff",
  };
}

function computePartIndexMap(spec: DesignSpec): Map<string, number> {
  const map = new Map<string, number>();
  const keyToNum = new Map<string, number>();
  let nextNum = 1;
  for (const part of spec.parts) {
    const groupKey = `${part.libraryKey}|${part.size.map((v) => Math.round(v)).join("x")}|${part.label}`;
    let num = keyToNum.get(groupKey);
    if (!num) {
      num = nextNum++;
      keyToNum.set(groupKey, num);
    }
    map.set(part.id, num);
  }
  return map;
}

function projectOrtho(
  part: SpecPart,
  view: "front" | "top" | "side"
): { u: number; v: number; w: number; h: number; depth: number } {
  const [x, y, z] = part.position;
  const [sx, sy, sz] = part.size;

  if (view === "front") {
    // X right, Y up (SVG Y down)
    return { u: x, v: -y, w: sx, h: sy, depth: z };
  }
  if (view === "top") {
    // X right, Z down (looking from +Y down)
    return { u: x, v: z, w: sx, h: sz, depth: y };
  }
  // Right side: looking from +X toward -X: -Z right, Y up
  return { u: -z, v: -y, w: sz, h: sy, depth: x };
}

function renderSilhouetteShapes(
  shapes: SilhouetteShape[],
  cx: number,
  cy: number,
  pw: number,
  ph: number,
  pal: ReturnType<typeof getPalette>,
  showHidden: boolean,
  occluded: boolean
): string {
  const out: string[] = [];
  for (const s of shapes) {
    const effectiveStyle = s.style === "center" ? "center" : occluded || s.style === "hidden" ? "hidden" : "solid";
    if (effectiveStyle === "hidden" && !showHidden) continue;

    const stroke =
      effectiveStyle === "center"
        ? pal.center
        : effectiveStyle === "hidden"
          ? pal.hidden
          : pal.line;
    const strokeWidth = effectiveStyle === "solid" ? 1.25 : 0.85;
    const dash =
      effectiveStyle === "center"
        ? ' stroke-dasharray="6 3 1.5 3"'
        : effectiveStyle === "hidden"
          ? ' stroke-dasharray="4 3"'
          : "";

    if (s.kind === "rect") {
      const rx = (s.x ?? -0.5) * pw + cx;
      const ry = (s.y ?? -0.5) * ph + cy;
      const rw = (s.w ?? 1) * pw;
      const rh = (s.h ?? 1) * ph;
      const corner = s.rx ? Math.min(rw, rh) * s.rx : 0;
      out.push(
        `<rect x="${fmt(rx)}" y="${fmt(ry)}" width="${fmt(Math.max(0.5, rw))}" height="${fmt(Math.max(0.5, rh))}"${
          corner > 0 ? ` rx="${fmt(corner)}"` : ""
        } fill="none" stroke="${stroke}" stroke-width="${strokeWidth}"${dash} />`
      );
    } else if (s.kind === "circle") {
      const ccx = (s.cx ?? 0) * pw + cx;
      const ccy = (s.cy ?? 0) * ph + cy;
      const r = (s.r ?? 0.4) * Math.min(pw, ph);
      out.push(
        `<circle cx="${fmt(ccx)}" cy="${fmt(ccy)}" r="${fmt(Math.max(0.5, r))}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}"${dash} />`
      );
    } else if (s.kind === "line") {
      const x1 = (s.x1 ?? -0.5) * pw + cx;
      const y1 = (s.y1 ?? 0) * ph + cy;
      const x2 = (s.x2 ?? 0.5) * pw + cx;
      const y2 = (s.y2 ?? 0) * ph + cy;
      out.push(
        `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${stroke}" stroke-width="${strokeWidth}"${dash} />`
      );
    }
  }
  return out.join("");
}

function isoProject(x: number, y: number, z: number): [number, number] {
  const cos30 = 0.8660254;
  const sin30 = 0.5;
  return [(x - z) * cos30, (x + z) * sin30 - y];
}

function renderIsoBox(
  part: SpecPart,
  scale: number,
  ox: number,
  oy: number,
  pal: ReturnType<typeof getPalette>,
  selected: boolean
): string {
  const [cx, cy, cz] = part.position;
  const [sx, sy, sz] = part.size;
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;

  const pt = (dx: number, dy: number, dz: number): string => {
    const [px, py] = isoProject(cx + dx, cy + dy, cz + dz);
    return `${fmt(ox + px * scale)},${fmt(oy + py * scale)}`;
  };

  // Top face (+Y)
  const top = [pt(-hx, hy, -hz), pt(hx, hy, -hz), pt(hx, hy, hz), pt(-hx, hy, hz)].join(" ");
  // Front-right face (+Z)
  const frontZ = [pt(-hx, hy, hz), pt(hx, hy, hz), pt(hx, -hy, hz), pt(-hx, -hy, hz)].join(" ");
  // Side-right face (+X)
  const sideX = [pt(hx, hy, -hz), pt(hx, hy, hz), pt(hx, -hy, hz), pt(hx, -hy, -hz)].join(" ");

  const fillTop = selected ? pal.fillSelected : pal.fill;
  const stroke = selected ? pal.accent : pal.line;
  const sw = selected ? 1.8 : 1.0;

  return `<g data-part-id="${esc(part.id)}">
    <polygon points="${frontZ}" fill="${fillTop}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" />
    <polygon points="${sideX}" fill="${fillTop}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" />
    <polygon points="${top}" fill="${pal.bg}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" />
  </g>`;
}

function renderDimLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  label: string,
  pal: ReturnType<typeof getPalette>,
  vertical = false
): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const textX = vertical ? mx - 12 : mx;
  const textY = vertical ? my : my - 5;
  const rotate = vertical ? ` transform="rotate(-90 ${fmt(textX)} ${fmt(textY)})"` : "";
  return `<g class="studio-dim">
    <line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${pal.dim}" stroke-width="0.9" marker-start="url(#dim-arrow)" marker-end="url(#dim-arrow)" />
    <text x="${fmt(textX)}" y="${fmt(textY)}" fill="${pal.dim}" font-family="ui-monospace, monospace" font-size="10" text-anchor="middle"${rotate}>${esc(label)}</text>
  </g>`;
}

function renderBalloon(
  x: number,
  y: number,
  num: number,
  partId: string,
  pal: ReturnType<typeof getPalette>,
  selected: boolean
): string {
  const stroke = selected ? pal.accent : pal.line;
  const r = 9;
  return `<g class="studio-balloon" data-part-id="${esc(partId)}" style="cursor:pointer">
    <circle cx="${fmt(x)}" cy="${fmt(y)}" r="${r}" fill="${pal.balloonBg}" stroke="${stroke}" stroke-width="${selected ? 2 : 1.1}" />
    <text x="${fmt(x)}" y="${fmt(y + 3.5)}" fill="${pal.text}" font-family="ui-monospace, monospace" font-size="9.5" font-weight="600" text-anchor="middle">${num}</text>
  </g>`;
}

function isOccludedByEarlier(
  a: { u: number; v: number; w: number; h: number; depth: number },
  others: Array<{ u: number; v: number; w: number; h: number; depth: number }>
): boolean {
  for (const b of others) {
    if (b.depth <= a.depth + 0.5) continue;
    const overlapX = Math.abs(a.u - b.u) * 2 < b.w * 0.92;
    const overlapY = Math.abs(a.v - b.v) * 2 < b.h * 0.92;
    if (overlapX && overlapY) return true;
  }
  return false;
}

export function renderDesignSpecToSvg(
  spec: DesignSpec,
  options: DrawingRenderOptions = {}
): string {
  const {
    version = 1,
    dateLabel = "Concept",
    theme = "light",
    showFront = true,
    showTop = true,
    showSide = true,
    showIso = true,
    showDimensions = true,
    showPartSizes = false,
    showHiddenLines = true,
    showGrid = true,
    showBalloons = true,
    selectedPartId = null,
    width = SHEET_W,
    height = SHEET_H,
  } = options;

  const pal = getPalette(theme);
  const bounds = getSpecBounds(spec);
  const [totalW, totalH, totalD] = bounds.size;
  const maxDim = Math.max(totalW, totalH, totalD, 40);
  const partIndex = computePartIndexMap(spec);

  // Third-angle cells inside the sheet (reserving bottom strip for title block)
  const margin = 22;
  const titleH = 92;
  const usableW = SHEET_W - margin * 2;
  const usableH = SHEET_H - margin * 2 - titleH;
  const cellW = usableW / 2;
  const cellH = usableH / 2;

  // Consistent scale across all three orthographic views
  const orthoScale = Math.min((cellW - 96) / maxDim, (cellH - 84) / maxDim);
  const scaleRatio = orthoScale >= 1 ? `${fmt(orthoScale)}:1` : `1:${fmt(1 / orthoScale)}`;

  const partsOut: string[] = [];

  partsOut.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SHEET_W} ${SHEET_H}" width="${width}" height="${height}" data-studio-drawing="v1" data-spec-version="${version}" role="img" aria-label="${esc(spec.title)} engineering concept drawing">`
  );
  partsOut.push(`<defs>
    <marker id="dim-arrow" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 2 L 6 4 L 1 6 z" fill="${pal.dim}" />
    </marker>
    <pattern id="sheet-grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="${pal.grid}" stroke-width="0.8" />
    </pattern>
  </defs>`);

  // Sheet background & border
  partsOut.push(`<rect x="0" y="0" width="${SHEET_W}" height="${SHEET_H}" fill="${pal.bg}" />`);
  if (showGrid) {
    partsOut.push(
      `<rect x="${margin}" y="${margin}" width="${usableW}" height="${usableH}" fill="url(#sheet-grid)" />`
    );
  }
  partsOut.push(
    `<rect x="${margin}" y="${margin}" width="${usableW}" height="${SHEET_H - margin * 2}" fill="none" stroke="${pal.border}" stroke-width="1.6" />`
  );
  // Cell dividers
  partsOut.push(
    `<line x1="${fmt(margin + cellW)}" y1="${margin}" x2="${fmt(margin + cellW)}" y2="${fmt(margin + usableH)}" stroke="${pal.border}" stroke-width="0.8" stroke-opacity="0.4" />`
  );
  partsOut.push(
    `<line x1="${margin}" y1="${fmt(margin + cellH)}" x2="${fmt(margin + usableW)}" y2="${fmt(margin + cellH)}" stroke="${pal.border}" stroke-width="0.8" stroke-opacity="0.4" />`
  );

  // Orthographic cell helper (Third-angle: Top = top-left, Front = bottom-left, Right Side = bottom-right)
  const renderOrthoCell = (
    view: "top" | "front" | "side",
    title: string,
    cellX: number,
    cellY: number
  ) => {
    const projected = spec.parts.map((part) => ({
      part,
      p: projectOrtho(part, view),
    }));
    projected.sort((a, b) => a.p.depth - b.p.depth);

    const viewCenterU =
      view === "side" ? -bounds.center[2] : bounds.center[0];
    const viewCenterV =
      view === "top" ? bounds.center[2] : -bounds.center[1];

    const ox = cellX + cellW / 2;
    const oy = cellY + cellH / 2 + 6;
    const allProj = projected.map((x) => x.p);

    partsOut.push(`<g data-view="${view}">`);
    partsOut.push(
      `<text x="${fmt(cellX + 14)}" y="${fmt(cellY + 22)}" fill="${pal.muted}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" font-weight="600" letter-spacing="0.08em">${title}</text>`
    );

    const seenBalloonNums = new Set<number>();
    for (const item of projected) {
      const { part, p } = item;
      const cx = ox + (p.u - viewCenterU) * orthoScale;
      const cy = oy + (p.v - viewCenterV) * orthoScale;
      const pw = Math.max(1, p.w * orthoScale);
      const ph = Math.max(1, p.h * orthoScale);
      const selected = part.id === selectedPartId;
      const occluded = isOccludedByEarlier(p, allProj);
      const shapes = getSilhouetteForKey(part.libraryKey)[view];

      partsOut.push(`<g data-part-id="${esc(part.id)}" style="cursor:pointer">`);
      if (selected) {
        partsOut.push(
          `<rect x="${fmt(cx - pw / 2 - 2)}" y="${fmt(cy - ph / 2 - 2)}" width="${fmt(pw + 4)}" height="${fmt(ph + 4)}" fill="${pal.fillSelected}" stroke="${pal.accent}" stroke-width="1.4" />`
        );
      }
      partsOut.push(renderSilhouetteShapes(shapes, cx, cy, pw, ph, pal, showHiddenLines, occluded));
      if (showPartSizes) {
        partsOut.push(
          `<text x="${fmt(cx)}" y="${fmt(cy + ph / 2 + 11)}" fill="${pal.muted}" font-family="ui-monospace, monospace" font-size="8.5" text-anchor="middle">≈${Math.round(p.w)}×${Math.round(p.h)}</text>`
        );
      }
      partsOut.push(`</g>`);

      if (showBalloons && view === "top") {
        const num = partIndex.get(part.id) ?? 1;
        if (!seenBalloonNums.has(num)) {
          seenBalloonNums.add(num);
          const bx = cx + pw / 2 + 8;
          const by = cy - ph / 2 - 8;
          partsOut.push(renderBalloon(bx, by, num, part.id, pal, selected));
        }
      }
    }

    if (showDimensions) {
      const spanU = (view === "side" ? totalD : totalW) * orthoScale;
      const spanV = (view === "top" ? totalD : totalH) * orthoScale;
      const left = ox - spanU / 2;
      const right = ox + spanU / 2;
      const top = oy - spanV / 2;
      const bottom = oy + spanV / 2;

      const labelH =
        view === "side"
          ? `≈ ${Math.round(totalD)} mm (D)`
          : `≈ ${Math.round(totalW)} mm (W)`;
      const labelV =
        view === "top"
          ? `≈ ${Math.round(totalD)} mm (D)`
          : `≈ ${Math.round(totalH)} mm (H)`;

      partsOut.push(renderDimLine(left, bottom + 24, right, bottom + 24, labelH, pal, false));
      partsOut.push(renderDimLine(left - 24, top, left - 24, bottom, labelV, pal, true));
    }

    partsOut.push(`</g>`);
  };

  if (showTop) renderOrthoCell("top", "TOP VIEW", margin, margin);
  if (showFront) renderOrthoCell("front", "FRONT VIEW", margin, margin + cellH);
  if (showSide) renderOrthoCell("side", "RIGHT SIDE VIEW", margin + cellW, margin + cellH);

  // Isometric cell (top-right)
  if (showIso) {
    const cellX = margin + cellW;
    const cellY = margin;
    const isoScale = orthoScale * 0.72;
    const [bcx, bcy] = isoProject(bounds.center[0], bounds.center[1], bounds.center[2]);
    const ox = cellX + cellW / 2 - bcx * isoScale;
    const oy = cellY + cellH / 2 + 8 - bcy * isoScale;

    partsOut.push(`<g data-view="iso">`);
    partsOut.push(
      `<text x="${fmt(cellX + 14)}" y="${fmt(cellY + 22)}" fill="${pal.muted}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" font-weight="600" letter-spacing="0.08em">ISOMETRIC VIEW</text>`
    );

    const sortedIso = [...spec.parts].sort(
      (a, b) => a.position[0] + a.position[2] + a.position[1] * 0.4 - (b.position[0] + b.position[2] + b.position[1] * 0.4)
    );
    for (const part of sortedIso) {
      partsOut.push(renderIsoBox(part, isoScale, ox, oy, pal, part.id === selectedPartId));
    }
    partsOut.push(`</g>`);
  }

  // Title block
  const tbY = margin + usableH;
  const tbH = titleH;
  partsOut.push(`<g data-title-block="true">`);
  partsOut.push(
    `<rect x="${margin}" y="${fmt(tbY)}" width="${usableW}" height="${tbH}" fill="${pal.fill}" stroke="${pal.border}" stroke-width="1.4" />`
  );
  partsOut.push(
    `<line x1="${fmt(margin + usableW * 0.56)}" y1="${fmt(tbY)}" x2="${fmt(margin + usableW * 0.56)}" y2="${fmt(tbY + tbH)}" stroke="${pal.border}" stroke-width="1" />`
  );
  partsOut.push(
    `<line x1="${fmt(margin + usableW * 0.78)}" y1="${fmt(tbY)}" x2="${fmt(margin + usableW * 0.78)}" y2="${fmt(tbY + tbH)}" stroke="${pal.border}" stroke-width="1" />`
  );
  partsOut.push(
    `<line x1="${fmt(margin + usableW * 0.56)}" y1="${fmt(tbY + tbH / 2)}" x2="${fmt(margin + usableW)}" y2="${fmt(tbY + tbH / 2)}" stroke="${pal.border}" stroke-width="0.8" />`
  );

  // Left: Title & disclaimer
  partsOut.push(
    `<text x="${margin + 18}" y="${fmt(tbY + 34)}" fill="${pal.text}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18" font-weight="700">${esc(spec.title)}</text>`
  );
  partsOut.push(
    `<text x="${margin + 18}" y="${fmt(tbY + 56)}" fill="${pal.muted}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">${esc(CONCEPT_DRAWING_LABEL)}  ·  Third-angle projection</text>`
  );
  const uniqueConnTypes = Array.from(
    new Set(spec.connections.map((c) => c.type))
  ) as ConnectionType[];
  const connLegendText =
    uniqueConnTypes.length > 0
      ? `CONNECTIONS: ${uniqueConnTypes
          .map((t) => `${CONNECTION_TYPE_META[t]?.symbol ?? "·"} ${CONNECTION_TYPE_META[t]?.label ?? t}`)
          .join("  ")}`
      : "";

  partsOut.push(
    `<text x="${margin + 18}" y="${fmt(tbY + 75)}" fill="${pal.muted}" font-family="ui-monospace, monospace" font-size="10">OVERALL ≈ ${Math.round(totalW)} × ${Math.round(totalH)} × ${Math.round(totalD)} mm  ·  ${spec.parts.length} parts (${spec.parts.filter((p) => p.generic || getPartDefinition(p.libraryKey)?.isGeneric).length} generic)${connLegendText ? `  ·  ${esc(connLegendText)}` : ""}</text>`
  );

  // Middle & Right cells
  const c1x = margin + usableW * 0.56 + 14;
  const c2x = margin + usableW * 0.78 + 14;
  partsOut.push(`<text x="${fmt(c1x)}" y="${fmt(tbY + 18)}" fill="${pal.muted}" font-size="9.5" font-family="ui-sans-serif, system-ui, sans-serif">VERSION</text>`);
  partsOut.push(`<text x="${fmt(c1x)}" y="${fmt(tbY + 36)}" fill="${pal.text}" font-size="13" font-weight="600" font-family="ui-monospace, monospace">v${version}</text>`);
  partsOut.push(`<text x="${fmt(c2x)}" y="${fmt(tbY + 18)}" fill="${pal.muted}" font-size="9.5" font-family="ui-sans-serif, system-ui, sans-serif">UNITS</text>`);
  partsOut.push(`<text x="${fmt(c2x)}" y="${fmt(tbY + 36)}" fill="${pal.text}" font-size="13" font-weight="600" font-family="ui-monospace, monospace">${spec.units}</text>`);
  partsOut.push(`<text x="${fmt(c1x)}" y="${fmt(tbY + 64)}" fill="${pal.muted}" font-size="9.5" font-family="ui-sans-serif, system-ui, sans-serif">DATE</text>`);
  partsOut.push(`<text x="${fmt(c1x)}" y="${fmt(tbY + 82)}" fill="${pal.text}" font-size="12" font-family="ui-monospace, monospace">${esc(dateLabel)}</text>`);
  partsOut.push(`<text x="${fmt(c2x)}" y="${fmt(tbY + 64)}" fill="${pal.muted}" font-size="9.5" font-family="ui-sans-serif, system-ui, sans-serif">SCALE (APPROX.)</text>`);
  partsOut.push(`<text x="${fmt(c2x)}" y="${fmt(tbY + 82)}" fill="${pal.text}" font-size="12" font-family="ui-monospace, monospace">${esc(scaleRatio)}</text>`);
  partsOut.push(`</g>`);

  partsOut.push(`</svg>`);
  return partsOut.join("\n");
}
