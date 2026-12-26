/**
 * Real Gerber (RS-274X, X2) and Excellon drill parser.
 * Zero external dependencies. Extracts geometry primitives, drill tables,
 * bounding boxes, X2 layer functions, and X2 net names.
 */

import { type BBox, bboxEmpty, bboxUnion, type Vec2 } from "./geometry";
import { milToMm } from "./units";

export type GerberLayerRole =
  | "top_copper"
  | "bottom_copper"
  | "inner_copper"
  | "top_mask"
  | "bottom_mask"
  | "top_silk"
  | "bottom_silk"
  | "top_paste"
  | "bottom_paste"
  | "outline"
  | "drill_pth"
  | "drill_npth"
  | "drill"
  | "unknown";

export const GERBER_ROLE_LABELS: Record<GerberLayerRole, string> = {
  top_copper: "Top Copper (F.Cu)",
  bottom_copper: "Bottom Copper (B.Cu)",
  inner_copper: "Inner Copper",
  top_mask: "Top Solder Mask (F.Mask)",
  bottom_mask: "Bottom Solder Mask (B.Mask)",
  top_silk: "Top Silkscreen (F.SilkS)",
  bottom_silk: "Bottom Silkscreen (B.SilkS)",
  top_paste: "Top Paste (F.Paste)",
  bottom_paste: "Bottom Paste (B.Paste)",
  outline: "Board Outline (Edge.Cuts)",
  drill_pth: "Drill (Plated / PTH)",
  drill_npth: "Drill (Non-Plated / NPTH)",
  drill: "Drill (Excellon)",
  unknown: "Unassigned Layer",
};

export interface GerberAperture {
  code: number;
  shape: "C" | "R" | "O" | "P";
  width: number; // mm (diameter for C/P)
  height: number; // mm
  hole?: number; // mm
}

export type GerberPrimitive =
  | {
      kind: "line";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      width: number;
      polarity: "dark" | "clear";
      net?: string;
    }
  | {
      kind: "flash";
      x: number;
      y: number;
      aperture: GerberAperture;
      polarity: "dark" | "clear";
      net?: string;
    }
  | {
      kind: "region";
      points: Vec2[];
      polarity: "dark" | "clear";
      net?: string;
    }
  | {
      kind: "arc";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      cx: number;
      cy: number;
      cw: boolean;
      width: number;
      polarity: "dark" | "clear";
      net?: string;
    }
  | {
      kind: "drill";
      x: number;
      y: number;
      diameter: number;
      tool: string;
      plated: boolean;
    };

export interface DrillToolEntry {
  tool: string;
  diameterMm: number;
  count: number;
  plated: boolean;
}

export interface ParsedGerberLayer {
  id: string;
  filename: string;
  role: GerberLayerRole;
  format: "gerber" | "excellon";
  primitives: GerberPrimitive[];
  bbox: BBox;
  drills: DrillToolEntry[];
  x2Attributes: Record<string, string>;
  nets: string[];
  warnings: string[];
  visible: boolean;
  opacity: number;
  color: string;
}

export function defaultColorForRole(role: GerberLayerRole): string {
  switch (role) {
    case "top_copper": return "#ef4444";
    case "bottom_copper": return "#3b82f6";
    case "inner_copper": return "#eab308";
    case "top_mask": return "#10b981";
    case "bottom_mask": return "#059669";
    case "top_silk": return "#f8fafc";
    case "bottom_silk": return "#cbd5e1";
    case "top_paste": return "#f97316";
    case "bottom_paste": return "#fb923c";
    case "outline": return "#facc15";
    case "drill_pth":
    case "drill_npth":
    case "drill": return "#e2e8f0";
    default: return "#94a3b8";
  }
}

export function detectLayerRole(
  filename: string,
  x2Attributes: Record<string, string> = {}
): GerberLayerRole {
  const fn = filename.toLowerCase();
  const fileFunc = (x2Attributes["FileFunction"] ?? "").toLowerCase();

  if (fileFunc) {
    if (fileFunc.startsWith("copper,l1,top")) return "top_copper";
    if (fileFunc.includes("copper") && fileFunc.includes(",bot")) return "bottom_copper";
    if (fileFunc.includes("copper") && fileFunc.includes(",inr")) return "inner_copper";
    if (fileFunc.includes("soldermask,top")) return "top_mask";
    if (fileFunc.includes("soldermask,bot")) return "bottom_mask";
    if (fileFunc.includes("legend,top")) return "top_silk";
    if (fileFunc.includes("legend,bot")) return "bottom_silk";
    if (fileFunc.includes("paste,top")) return "top_paste";
    if (fileFunc.includes("paste,bot")) return "bottom_paste";
    if (fileFunc.includes("profile")) return "outline";
    if (fileFunc.includes("nonplated")) return "drill_npth";
    if (fileFunc.includes("plated")) return "drill_pth";
  }

  // Filename conventions (KiCad, Protel, Altium, Eagle, JLCPCB/PCBWay)
  if (fn.endsWith(".drl") || fn.endsWith(".xln") || fn.endsWith(".exc") || fn.endsWith(".txt")) {
    if (fn.includes("npth") || fn.includes("nonplated") || fn.includes("non_plated")) return "drill_npth";
    if (fn.includes("pth") || fn.includes("plated")) return "drill_pth";
    return "drill";
  }
  if (fn.includes("edge_cuts") || fn.includes("edge.cuts") || fn.includes("outline") || fn.endsWith(".gm1") || fn.endsWith(".gko") || fn.endsWith(".gbr.gm1")) return "outline";
  if (fn.includes("f_cu") || fn.includes("f.cu") || fn.endsWith(".gtl") || fn.includes("top_copper") || fn.includes("topcopper")) return "top_copper";
  if (fn.includes("b_cu") || fn.includes("b.cu") || fn.endsWith(".gbl") || fn.includes("bottom_copper") || fn.includes("bot_copper")) return "bottom_copper";
  if (fn.includes("in1") || fn.includes("in2") || fn.endsWith(".g1") || fn.endsWith(".g2") || fn.endsWith(".gl2") || fn.endsWith(".gl3")) return "inner_copper";
  if (fn.includes("f_mask") || fn.includes("f.mask") || fn.endsWith(".gts") || fn.includes("top_mask") || fn.includes("soldermask_top")) return "top_mask";
  if (fn.includes("b_mask") || fn.includes("b.mask") || fn.endsWith(".gbs") || fn.includes("bot_mask") || fn.includes("soldermask_bot")) return "bottom_mask";
  if (fn.includes("f_silks") || fn.includes("f.silks") || fn.endsWith(".gto") || fn.includes("top_silk") || fn.includes("legend_top")) return "top_silk";
  if (fn.includes("b_silks") || fn.includes("b.silks") || fn.endsWith(".gbo") || fn.includes("bot_silk") || fn.includes("legend_bot")) return "bottom_silk";
  if (fn.includes("f_paste") || fn.includes("f.paste") || fn.endsWith(".gtp") || fn.includes("top_paste")) return "top_paste";
  if (fn.includes("b_paste") || fn.includes("b.paste") || fn.endsWith(".gbp") || fn.includes("bot_paste")) return "bottom_paste";
  return "unknown";
}

function parseGerberNumber(raw: string, decimals: number, ints: number, zeroMode: "L" | "T"): number {
  const neg = raw.startsWith("-");
  const clean = raw.replace(/^[+-]/, "");
  let padded = clean;
  const total = ints + decimals;
  if (zeroMode === "L") {
    padded = clean.padStart(total, "0");
  } else {
    padded = clean.padEnd(total, "0");
  }
  const intVal = Number(padded);
  if (!Number.isFinite(intVal)) return 0;
  const scaled = intVal / 10 ** decimals;
  return neg ? -scaled : scaled;
}

function expandBBoxWithPrim(box: BBox, p: GerberPrimitive): BBox {
  if (p.kind === "line") {
    const r = p.width / 2;
    return bboxUnion(box, {
      minX: Math.min(p.x1, p.x2) - r,
      minY: Math.min(p.y1, p.y2) - r,
      maxX: Math.max(p.x1, p.x2) + r,
      maxY: Math.max(p.y1, p.y2) + r,
    });
  }
  if (p.kind === "flash") {
    const rx = p.aperture.width / 2;
    const ry = p.aperture.height / 2;
    return bboxUnion(box, { minX: p.x - rx, minY: p.y - ry, maxX: p.x + rx, maxY: p.y + ry });
  }
  if (p.kind === "drill") {
    const r = p.diameter / 2;
    return bboxUnion(box, { minX: p.x - r, minY: p.y - r, maxX: p.x + r, maxY: p.y + r });
  }
  if (p.kind === "region") {
    let b = box;
    for (const pt of p.points) {
      b = bboxUnion(b, { minX: pt.x, minY: pt.y, maxX: pt.x, maxY: pt.y });
    }
    return b;
  }
  if (p.kind === "arc") {
    const r = Math.hypot(p.x1 - p.cx, p.y1 - p.cy) + p.width / 2;
    return bboxUnion(box, {
      minX: Math.min(p.x1, p.x2, p.cx - r),
      minY: Math.min(p.y1, p.y2, p.cy - r),
      maxX: Math.max(p.x1, p.x2, p.cx + r),
      maxY: Math.max(p.y1, p.y2, p.cy + r),
    });
  }
  return box;
}

/** Parse a Gerber RS-274X / X2 file string into a ParsedGerberLayer */
export function parseGerberFile(content: string, filename: string): ParsedGerberLayer {
  const warnings: string[] = [];
  const x2Attributes: Record<string, string> = {};
  const netsSet = new Set<string>();
  const apertures = new Map<number, GerberAperture>();
  const primitives: GerberPrimitive[] = [];

  let unit: "mm" | "in" = "mm";
  let ints = 4;
  let decimals = 6;
  let zeroMode: "L" | "T" = "L";
  let incremental = false;
  let polarity: "dark" | "clear" = "dark";
  let interp: "linear" | "cw" | "ccw" = "linear";
  let inRegion = false;
  let regionPts: Vec2[] = [];
  let currentAp = 0;
  let currentNet: string | undefined;
  let cx = 0;
  let cy = 0;
  let seenGerberToken = false;

  const toMm = (v: number) => (unit === "in" ? milToMm(v * 1000) : v);

  // Strip newlines inside extended commands %...%
  const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const blocks: string[] = [];
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i]!;
    if (ch === "%") {
      const end = normalized.indexOf("%", i + 1);
      if (end === -1) {
        warnings.push("Unterminated extended command (%) in Gerber file.");
        break;
      }
      blocks.push(normalized.slice(i, end + 1));
      i = end + 1;
    } else {
      const end = normalized.indexOf("*", i);
      const nextPct = normalized.indexOf("%", i);
      if (end === -1 && nextPct === -1) break;
      if (nextPct !== -1 && (end === -1 || nextPct < end)) {
        const chunk = normalized.slice(i, nextPct).trim();
        if (chunk) blocks.push(chunk);
        i = nextPct;
      } else {
        const chunk = normalized.slice(i, end).trim();
        if (chunk) blocks.push(chunk);
        i = end + 1;
      }
    }
  }

  for (const rawBlock of blocks) {
    const block = rawBlock.trim();
    if (!block) continue;

    // Extended command %...%
    if (block.startsWith("%") && block.endsWith("%")) {
      seenGerberToken = true;
      const inner = block.slice(1, -1).replace(/\*/g, "").trim();
      if (inner.startsWith("FS")) {
        const m = inner.match(/^FS([LT])([AI])X(\d)(\d)Y(\d)(\d)/);
        if (m) {
          zeroMode = m[1] === "T" ? "T" : "L";
          incremental = m[2] === "I";
          ints = Number(m[3]);
          decimals = Number(m[4]);
        }
      } else if (inner.startsWith("MO")) {
        unit = inner.includes("IN") ? "in" : "mm";
      } else if (inner.startsWith("LP")) {
        polarity = inner.includes("C") ? "clear" : "dark";
      } else if (inner.startsWith("AD")) {
        const m = inner.match(/^ADD(\d+)([CROP])(?:,([\d.Xx+-]+))?/);
        if (m) {
          const code = Number(m[1]);
          const shape = m[2] as "C" | "R" | "O" | "P";
          const params = (m[3] ?? "0").split(/[Xx]/).map(Number);
          const w = toMm(params[0] || 0);
          const h = shape === "C" || shape === "P" ? w : toMm(params[1] ?? params[0] ?? 0);
          const hole = shape === "C" ? (params[1] ? toMm(params[1]) : undefined) : params[2] ? toMm(params[2]) : undefined;
          apertures.set(code, { code, shape, width: w, height: h, hole });
        } else {
          warnings.push(`Unsupported aperture definition skipped: ${inner.slice(0, 40)}`);
        }
      } else if (inner.startsWith("TF.")) {
        const rest = inner.slice(3);
        const comma = rest.indexOf(",");
        if (comma !== -1) {
          x2Attributes[rest.slice(0, comma)] = rest.slice(comma + 1);
        } else {
          x2Attributes[rest] = "";
        }
      } else if (inner.startsWith("TO.N,")) {
        const net = inner.slice(5).trim();
        currentNet = net || undefined;
        if (net) netsSet.add(net);
      } else if (inner.startsWith("TD")) {
        if (inner === "TD" || inner === "TD.N") currentNet = undefined;
      }
      continue;
    }

    // Comment
    if (block.startsWith("G04")) continue;
    if (block === "M02") break;

    // Region mode
    if (block.includes("G36")) {
      inRegion = true;
      regionPts = [];
      continue;
    }
    if (block.includes("G37")) {
      if (inRegion && regionPts.length >= 3) {
        primitives.push({ kind: "region", points: regionPts, polarity, net: currentNet });
      }
      inRegion = false;
      regionPts = [];
      continue;
    }

    // Interpolation mode
    if (/G0?1(?:\D|$)/.test(block)) interp = "linear";
    if (/G0?2(?:\D|$)/.test(block)) interp = "cw";
    if (/G0?3(?:\D|$)/.test(block)) interp = "ccw";

    // Aperture select (D10+)
    const apSel = block.match(/^(?:G54)?D(\d+)$/);
    if (apSel && Number(apSel[1]) >= 10) {
      currentAp = Number(apSel[1]);
      seenGerberToken = true;
      continue;
    }

    // Coordinate / operation command
    const xm = block.match(/X([+-]?\d+)/);
    const ym = block.match(/Y([+-]?\d+)/);
    const im = block.match(/I([+-]?\d+)/);
    const jm = block.match(/J([+-]?\d+)/);
    const dm = block.match(/D0?([123])$/);

    if (xm || ym || dm) {
      seenGerberToken = true;
      const nx = xm
        ? incremental
          ? cx + toMm(parseGerberNumber(xm[1]!, decimals, ints, zeroMode))
          : toMm(parseGerberNumber(xm[1]!, decimals, ints, zeroMode))
        : cx;
      const ny = ym
        ? incremental
          ? cy + toMm(parseGerberNumber(ym[1]!, decimals, ints, zeroMode))
          : toMm(parseGerberNumber(ym[1]!, decimals, ints, zeroMode))
        : cy;
      const op = dm ? Number(dm[1]) : 2;

      if (inRegion) {
        if (op === 2) {
          if (regionPts.length >= 3) {
            primitives.push({ kind: "region", points: regionPts, polarity, net: currentNet });
          }
          regionPts = [{ x: nx, y: ny }];
        } else if (op === 1) {
          regionPts.push({ x: nx, y: ny });
        }
      } else {
        const ap = apertures.get(currentAp);
        const w = ap?.width ?? 0.2;
        if (op === 1) {
          if (interp === "linear") {
            primitives.push({
              kind: "line",
              x1: cx,
              y1: cy,
              x2: nx,
              y2: ny,
              width: w,
              polarity,
              net: currentNet,
            });
          } else {
            const ox = im ? toMm(parseGerberNumber(im[1]!, decimals, ints, zeroMode)) : 0;
            const oy = jm ? toMm(parseGerberNumber(jm[1]!, decimals, ints, zeroMode)) : 0;
            primitives.push({
              kind: "arc",
              x1: cx,
              y1: cy,
              x2: nx,
              y2: ny,
              cx: cx + ox,
              cy: cy + oy,
              cw: interp === "cw",
              width: w,
              polarity,
              net: currentNet,
            });
          }
        } else if (op === 3 && ap) {
          primitives.push({
            kind: "flash",
            x: nx,
            y: ny,
            aperture: ap,
            polarity,
            net: currentNet,
          });
        }
      }
      cx = nx;
      cy = ny;
    }
  }

  if (!seenGerberToken || primitives.length === 0) {
    warnings.push(
      seenGerberToken
        ? "No drawable Gerber primitives found in file."
        : "File does not look like a valid RS-274X/X2 Gerber file."
    );
  }

  let bbox = bboxEmpty();
  for (const p of primitives) bbox = expandBBoxWithPrim(bbox, p);
  if (!Number.isFinite(bbox.minX)) bbox = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

  const role = detectLayerRole(filename, x2Attributes);
  return {
    id: `gl_${Math.random().toString(36).slice(2, 9)}`,
    filename,
    role,
    format: "gerber",
    primitives,
    bbox,
    drills: [],
    x2Attributes,
    nets: Array.from(netsSet),
    warnings,
    visible: role !== "top_paste" && role !== "bottom_paste",
    opacity: role === "top_mask" || role === "bottom_mask" ? 0.55 : role === "bottom_copper" ? 0.78 : 0.92,
    color: defaultColorForRole(role),
  };
}

/** Parse an Excellon drill file (.drl / .xln / .exc) */
export function parseExcellonFile(content: string, filename: string): ParsedGerberLayer {
  const warnings: string[] = [];
  const x2Attributes: Record<string, string> = {};
  const tools = new Map<string, { diameterMm: number; count: number }>();
  const primitives: GerberPrimitive[] = [];
  let unit: "mm" | "in" = "mm";
  let currentTool = "T1";
  let inHeader = true;
  const isNpth = /npth|non.?plated/i.test(filename);

  const lines = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith(";")) {
      const m = line.match(/^;#@!\s*TF\.([^,]+),?(.*)$/);
      if (m) x2Attributes[m[1]!.trim()] = (m[2] ?? "").trim();
      continue;
    }
    if (line === "M48") {
      inHeader = true;
      continue;
    }
    if (line === "%" || line === "M95") {
      inHeader = false;
      continue;
    }
    if (line === "M30" || line === "M00") break;

    if (line.startsWith("METRIC")) {
      unit = "mm";
      continue;
    }
    if (line.startsWith("INCH")) {
      unit = "in";
      continue;
    }

    // Tool definition: T01C0.800 or T1C0.0315
    const tDef = line.match(/^(T\d+).*?C([\d.]+)/);
    if (tDef && inHeader) {
      const tool = tDef[1]!;
      const rawDia = Number(tDef[2]);
      const diameterMm = unit === "in" ? milToMm(rawDia * 1000) : rawDia;
      tools.set(tool, { diameterMm, count: 0 });
      continue;
    }

    // Tool select: T01
    const tSel = line.match(/^(T\d+)$/);
    if (tSel && !inHeader) {
      currentTool = tSel[1]!;
      continue;
    }

    // Drill hit: X12.34Y-5.67
    const hit = line.match(/^X([+-]?[\d.]+)Y([+-]?[\d.]+)/);
    if (hit) {
      inHeader = false;
      const rx = Number(hit[1]);
      const ry = Number(hit[2]);
      const x = unit === "in" ? milToMm(rx * 1000) : rx;
      const y = unit === "in" ? milToMm(ry * 1000) : ry;
      const entry = tools.get(currentTool) ?? { diameterMm: 0.8, count: 0 };
      entry.count += 1;
      tools.set(currentTool, entry);
      primitives.push({
        kind: "drill",
        x,
        y,
        diameter: entry.diameterMm,
        tool: currentTool,
        plated: !isNpth && !(x2Attributes["FileFunction"] ?? "").toLowerCase().includes("nonplated"),
      });
    }
  }

  if (primitives.length === 0) {
    warnings.push("No drill hits found in Excellon file.");
  }

  let bbox = bboxEmpty();
  for (const p of primitives) bbox = expandBBoxWithPrim(bbox, p);
  if (!Number.isFinite(bbox.minX)) bbox = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

  const role = detectLayerRole(filename, x2Attributes);
  const drills: DrillToolEntry[] = Array.from(tools.entries())
    .filter(([, v]) => v.count > 0)
    .map(([tool, v]) => ({
      tool,
      diameterMm: Number(v.diameterMm.toFixed(4)),
      count: v.count,
      plated: role !== "drill_npth",
    }));

  return {
    id: `gl_${Math.random().toString(36).slice(2, 9)}`,
    filename,
    role: role === "unknown" ? "drill" : role,
    format: "excellon",
    primitives,
    bbox,
    drills,
    x2Attributes,
    nets: [],
    warnings,
    visible: true,
    opacity: 0.95,
    color: defaultColorForRole(role === "unknown" ? "drill" : role),
  };
}

/** Auto-detect whether a file is Excellon or Gerber and parse it */
export function parseManufacturingFile(content: string, filename: string): ParsedGerberLayer {
  const lower = filename.toLowerCase();
  const looksExcellon =
    lower.endsWith(".drl") ||
    lower.endsWith(".xln") ||
    lower.endsWith(".exc") ||
    /^M48\b/m.test(content.slice(0, 500));
  if (looksExcellon) return parseExcellonFile(content, filename);
  return parseGerberFile(content, filename);
}
