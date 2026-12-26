/**
 * Manufacturing outputs generator:
 * - RS-274X Gerber with X2 attributes (per layer)
 * - Excellon drill files (PTH & NPTH separated)
 * - Pick-and-Place CSV
 * - BOM CSV
 * - SVG plot
 * - Single ZIP fabrication package (via jszip)
 */

import JSZip from "jszip";
import { rotatePoint } from "./geometry";
import type { PcbBoard, PcbFootprint, PcbLayerId, PcbPadInstance, PcbStudioProject } from "./types";

function fmtCoord(mm: number): string {
  // Format 4.6 mm integer (1 nm precision, no decimal point)
  const nm = Math.round(mm * 1_000_000);
  return String(nm);
}

function fmtSize(mm: number): string {
  return mm.toFixed(4);
}

export function padWorldPos(fp: PcbFootprint, pad: PcbPadInstance): { x: number; y: number } {
  const lx = fp.side === "B" ? -pad.x : pad.x;
  const rot = rotatePoint({ x: lx, y: pad.y }, fp.rotation);
  return { x: fp.x + rot.x, y: fp.y + rot.y };
}

function x2FileFunctionForLayer(layer: PcbLayerId): string {
  switch (layer) {
    case "F.Cu": return "Copper,L1,Top";
    case "B.Cu": return "Copper,L2,Bot";
    case "In1.Cu": return "Copper,L2,Inr";
    case "In2.Cu": return "Copper,L3,Inr";
    case "F.Mask": return "Soldermask,Top";
    case "B.Mask": return "Soldermask,Bot";
    case "F.SilkS": return "Legend,Top";
    case "B.SilkS": return "Legend,Bot";
    case "F.Paste": return "Paste,Top";
    case "B.Paste": return "Paste,Bot";
    case "Edge.Cuts": return "Profile,NP";
    default: return `Other,${layer}`;
  }
}

export function layerFilename(baseName: string, layer: PcbLayerId): string {
  const safe = baseName.replace(/[^a-zA-Z0-9_-]+/g, "_");
  const extMap: Record<PcbLayerId, string> = {
    "F.Cu": "F_Cu.gtl",
    "B.Cu": "B_Cu.gbl",
    "In1.Cu": "In1_Cu.g1",
    "In2.Cu": "In2_Cu.g2",
    "F.Mask": "F_Mask.gts",
    "B.Mask": "B_Mask.gbs",
    "F.SilkS": "F_SilkS.gto",
    "B.SilkS": "B_SilkS.gbo",
    "F.Paste": "F_Paste.gtp",
    "B.Paste": "B_Paste.gbp",
    "F.Fab": "F_Fab.gbr",
    "B.Fab": "B_Fab.gbr",
    "F.CrtYd": "F_CrtYd.gbr",
    "B.CrtYd": "B_CrtYd.gbr",
    "Edge.Cuts": "Edge_Cuts.gm1",
  };
  return `${safe}-${extMap[layer]}`;
}

export function exportGerberLayer(board: PcbBoard, layer: PcbLayerId, projectName = "board"): string {
  const lines: string[] = [
    `%TF.GenerationSoftware,InnovativeyoU,PCB Studio,1.0*%`,
    `%TF.CreationDate,${new Date().toISOString()}*%`,
    `%TF.ProjectId,${projectName.replace(/[,*]/g, "_")},1.0*%`,
    `%TF.FileFunction,${x2FileFunctionForLayer(layer)}*%`,
    `%TF.FilePolarity,Positive*%`,
    `%FSLAX46Y46*%`,
    `%MOMM*%`,
    `%LPD*%`,
  ];

  const apertures = new Map<string, number>();
  const apDefs: string[] = [];
  let nextAp = 10;
  const getAp = (shape: "C" | "R" | "O", w: number, h: number): number => {
    const key = `${shape}:${fmtSize(w)}:${fmtSize(h)}`;
    const existing = apertures.get(key);
    if (existing !== undefined) return existing;
    const code = nextAp++;
    apertures.set(key, code);
    if (shape === "C") apDefs.push(`%ADD${code}C,${fmtSize(w)}*%`);
    else apDefs.push(`%ADD${code}${shape},${fmtSize(w)}X${fmtSize(h)}*%`);
    return code;
  };

  const body: string[] = [];
  let activeAp = -1;
  let activeNet = "";

  const selectAp = (code: number) => {
    if (activeAp !== code) {
      body.push(`D${code}*`);
      activeAp = code;
    }
  };
  const selectNet = (net: string) => {
    if (net && net !== activeNet) {
      body.push(`%TO.N,${net}*%`);
      activeNet = net;
    } else if (!net && activeNet) {
      body.push(`%TD.N*%`);
      activeNet = "";
    }
  };

  if (layer === "Edge.Cuts") {
    const ap = getAp("C", 0.1, 0.1);
    selectAp(ap);
    for (const seg of board.outline) {
      if (seg.kind === "line") {
        body.push(`X${fmtCoord(seg.x1)}Y${fmtCoord(seg.y1)}D02*`);
        body.push(`X${fmtCoord(seg.x2)}Y${fmtCoord(seg.y2)}D01*`);
      } else if (seg.kind === "rect") {
        const x1 = seg.x1, y1 = seg.y1, x2 = seg.x2, y2 = seg.y2;
        body.push(`X${fmtCoord(x1)}Y${fmtCoord(y1)}D02*`);
        body.push(`X${fmtCoord(x2)}Y${fmtCoord(y1)}D01*`);
        body.push(`X${fmtCoord(x2)}Y${fmtCoord(y2)}D01*`);
        body.push(`X${fmtCoord(x1)}Y${fmtCoord(y2)}D01*`);
        body.push(`X${fmtCoord(x1)}Y${fmtCoord(y1)}D01*`);
      } else if (seg.kind === "circle" && seg.cx !== undefined && seg.cy !== undefined && seg.r) {
        const segs = 32;
        for (let i = 0; i <= segs; i++) {
          const a = (i * 2 * Math.PI) / segs;
          const px = seg.cx + Math.cos(a) * seg.r;
          const py = seg.cy + Math.sin(a) * seg.r;
          body.push(`X${fmtCoord(px)}Y${fmtCoord(py)}${i === 0 ? "D02" : "D01"}*`);
        }
      }
    }
  }

  // Copper layers: zones, tracks, vias, pads
  const isCopper = layer === "F.Cu" || layer === "B.Cu" || layer === "In1.Cu" || layer === "In2.Cu";
  if (isCopper) {
    // Zones
    for (const z of board.zones) {
      if (z.layer !== layer) continue;
      selectNet(z.net);
      for (const poly of z.filledPolygons) {
        if (poly.length < 3) continue;
        body.push(`G36*`);
        poly.forEach((pt, idx) => {
          body.push(`X${fmtCoord(pt.x)}Y${fmtCoord(pt.y)}${idx === 0 ? "D02" : "D01"}*`);
        });
        body.push(`X${fmtCoord(poly[0]!.x)}Y${fmtCoord(poly[0]!.y)}D01*`);
        body.push(`G37*`);
      }
    }
    // Tracks
    for (const t of board.tracks) {
      if (t.layer !== layer) continue;
      selectNet(t.net);
      selectAp(getAp("C", t.width, t.width));
      body.push(`X${fmtCoord(t.x1)}Y${fmtCoord(t.y1)}D02*`);
      body.push(`X${fmtCoord(t.x2)}Y${fmtCoord(t.y2)}D01*`);
    }
    // Vias
    for (const v of board.vias) {
      selectNet(v.net);
      selectAp(getAp("C", v.size, v.size));
      body.push(`X${fmtCoord(v.x)}Y${fmtCoord(v.y)}D03*`);
    }
  }

  // Pads for copper, mask, paste
  const isMask = layer === "F.Mask" || layer === "B.Mask";
  const isPaste = layer === "F.Paste" || layer === "B.Paste";
  if (isCopper || isMask || isPaste) {
    const maskExpand = isMask ? 0.05 : 0;
    for (const fp of board.footprints) {
      for (const pad of fp.pads) {
        if (pad.type === "np_thru_hole") continue;
        if (isPaste && pad.type !== "smd") continue;
        const padLayers = pad.layers.map((l) => {
          if (fp.side === "B") {
            if (l === "F.Cu") return "B.Cu";
            if (l === "B.Cu") return "F.Cu";
            if (l === "F.Mask") return "B.Mask";
            if (l === "B.Mask") return "F.Mask";
            if (l === "F.Paste") return "B.Paste";
            if (l === "B.Paste") return "F.Paste";
          }
          return l;
        });
        if (!padLayers.includes(layer)) continue;
        const pos = padWorldPos(fp, pad);
        const shape = pad.shape === "circle" ? "C" : pad.shape === "oval" ? "O" : "R";
        const rot90 = Math.abs(Math.round(fp.rotation)) % 180 === 90;
        const w = (rot90 ? pad.h : pad.w) + maskExpand * 2;
        const h = (rot90 ? pad.w : pad.h) + maskExpand * 2;
        if (isCopper) selectNet(pad.net);
        selectAp(getAp(shape, w, h));
        body.push(`X${fmtCoord(pos.x)}Y${fmtCoord(pos.y)}D03*`);
      }
    }
  }

  // Silkscreen lines
  if (layer === "F.SilkS" || layer === "B.SilkS") {
    const targetSide = layer === "F.SilkS" ? "F" : "B";
    selectNet("");
    selectAp(getAp("C", 0.12, 0.12));
    for (const fp of board.footprints) {
      if (fp.side !== targetSide) continue;
      for (const l of fp.silkLines) {
        const p1 = rotatePoint({ x: fp.side === "B" ? -l.x1 : l.x1, y: l.y1 }, fp.rotation);
        const p2 = rotatePoint({ x: fp.side === "B" ? -l.x2 : l.x2, y: l.y2 }, fp.rotation);
        body.push(`X${fmtCoord(fp.x + p1.x)}Y${fmtCoord(fp.y + p1.y)}D02*`);
        body.push(`X${fmtCoord(fp.x + p2.x)}Y${fmtCoord(fp.y + p2.y)}D01*`);
      }
    }
  }

  lines.push(...apDefs, ...body, "M02*");
  return lines.join("\n") + "\n";
}

export function exportExcellonDrill(
  board: PcbBoard,
  mode: "PTH" | "NPTH"
): string {
  const drillsBySize = new Map<string, Array<{ x: number; y: number }>>();
  const addHole = (dia: number, x: number, y: number) => {
    const key = dia.toFixed(3);
    const arr = drillsBySize.get(key) ?? [];
    arr.push({ x, y });
    drillsBySize.set(key, arr);
  };

  if (mode === "PTH") {
    for (const v of board.vias) addHole(v.drill, v.x, v.y);
    for (const fp of board.footprints) {
      for (const pad of fp.pads) {
        if (pad.type === "thru_hole" && pad.drill && pad.drill > 0) {
          const pos = padWorldPos(fp, pad);
          addHole(pad.drill, pos.x, pos.y);
        }
      }
    }
  } else {
    for (const fp of board.footprints) {
      for (const pad of fp.pads) {
        if (pad.type === "np_thru_hole" && pad.drill && pad.drill > 0) {
          const pos = padWorldPos(fp, pad);
          addHole(pad.drill, pos.x, pos.y);
        }
      }
    }
  }

  const lines: string[] = [
    "M48",
    `%`,
  ];
  const header: string[] = [
    "M48",
    `;#@! TF.FileFunction,${mode === "PTH" ? "Plated" : "NonPlated"},1,2,${mode}`,
    "METRIC,TZ",
  ];
  const body: string[] = [];
  let toolIdx = 1;
  for (const [sizeStr, hits] of drillsBySize.entries()) {
    const tName = `T${toolIdx++}`;
    header.push(`${tName}C${sizeStr}`);
    body.push(tName);
    for (const h of hits) {
      body.push(`X${h.x.toFixed(3)}Y${h.y.toFixed(3)}`);
    }
  }
  header.push("%");
  void lines;
  return [...header, ...body, "M30"].join("\n") + "\n";
}

export function exportPickAndPlaceCsv(board: PcbBoard): string {
  const rows = ["Designator,Value,Package,Mid X (mm),Mid Y (mm),Rotation,Layer"];
  for (const fp of board.footprints) {
    rows.push(
      [
        fp.ref,
        `"${(fp.value || "").replace(/"/g, '""')}"`,
        fp.footprintKey,
        fp.x.toFixed(3),
        fp.y.toFixed(3),
        fp.rotation.toFixed(1),
        fp.side === "F" ? "Top" : "Bottom",
      ].join(",")
    );
  }
  return rows.join("\n") + "\n";
}

export function exportBoardBomCsv(board: PcbBoard): string {
  const grouped = new Map<string, { refs: string[]; value: string; footprint: string; qty: number }>();
  for (const fp of board.footprints) {
    const key = `${fp.value}|${fp.footprintKey}`;
    const g = grouped.get(key) ?? { refs: [], value: fp.value, footprint: fp.footprintKey, qty: 0 };
    g.refs.push(fp.ref);
    g.qty += 1;
    grouped.set(key, g);
  }
  const rows = ["References,Value,Footprint,Quantity"];
  for (const g of grouped.values()) {
    rows.push(`"${g.refs.join(" ")}","${(g.value || "").replace(/"/g, '""')}","${g.footprint}",${g.qty}`);
  }
  return rows.join("\n") + "\n";
}

export function exportBoardSvg(board: PcbBoard, layers: PcbLayerId[] = ["Edge.Cuts", "B.Cu", "F.Cu", "F.SilkS"]): string {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const seg of board.outline) {
    xs.push(seg.x1, seg.x2);
    ys.push(seg.y1, seg.y2);
  }
  for (const fp of board.footprints) {
    xs.push(fp.x - 2, fp.x + 2);
    ys.push(fp.y - 2, fp.y + 2);
  }
  const minX = (xs.length ? Math.min(...xs) : 0) - 2;
  const minY = (ys.length ? Math.min(...ys) : 0) - 2;
  const maxX = (xs.length ? Math.max(...xs) : 30) + 2;
  const maxY = (ys.length ? Math.max(...ys) : 20) + 2;
  const w = Math.max(10, maxX - minX);
  const h = Math.max(10, maxY - minY);

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${w} ${h}" width="${w}mm" height="${h}mm">`,
    `<rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="#0b0e14"/>`,
  ];

  if (layers.includes("B.Cu")) {
    for (const t of board.tracks.filter((x) => x.layer === "B.Cu")) {
      parts.push(`<line x1="${t.x1}" y1="${t.y1}" x2="${t.x2}" y2="${t.y2}" stroke="#3b82f6" stroke-width="${t.width}" stroke-linecap="round"/>`);
    }
  }
  if (layers.includes("F.Cu")) {
    for (const t of board.tracks.filter((x) => x.layer === "F.Cu")) {
      parts.push(`<line x1="${t.x1}" y1="${t.y1}" x2="${t.x2}" y2="${t.y2}" stroke="#ef4444" stroke-width="${t.width}" stroke-linecap="round"/>`);
    }
  }
  for (const fp of board.footprints) {
    for (const p of fp.pads) {
      const pos = padWorldPos(fp, p);
      if (p.shape === "circle") {
        parts.push(`<circle cx="${pos.x}" cy="${pos.y}" r="${p.w / 2}" fill="#eab308"/>`);
      } else {
        parts.push(`<rect x="${pos.x - p.w / 2}" y="${pos.y - p.h / 2}" width="${p.w}" height="${p.h}" fill="#eab308"/>`);
      }
    }
  }
  for (const v of board.vias) {
    parts.push(`<circle cx="${v.x}" cy="${v.y}" r="${v.size / 2}" fill="#cbd5e1"/>`);
    parts.push(`<circle cx="${v.x}" cy="${v.y}" r="${v.drill / 2}" fill="#0b0e14"/>`);
  }
  if (layers.includes("Edge.Cuts")) {
    for (const s of board.outline) {
      if (s.kind === "line") {
        parts.push(`<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="#facc15" stroke-width="0.15"/>`);
      } else if (s.kind === "rect") {
        parts.push(`<rect x="${Math.min(s.x1, s.x2)}" y="${Math.min(s.y1, s.y2)}" width="${Math.abs(s.x2 - s.x1)}" height="${Math.abs(s.y2 - s.y1)}" fill="none" stroke="#facc15" stroke-width="0.15"/>`);
      }
    }
  }
  parts.push(`</svg>`);
  return parts.join("\n");
}

export async function buildFabricationZip(project: PcbStudioProject): Promise<Blob> {
  const zip = new JSZip();
  const base = project.name || "board";
  const layers: PcbLayerId[] = [
    "F.Cu",
    "B.Cu",
    "F.Mask",
    "B.Mask",
    "F.SilkS",
    "B.SilkS",
    "F.Paste",
    "B.Paste",
    "Edge.Cuts",
  ];
  for (const layer of layers) {
    zip.file(layerFilename(base, layer), exportGerberLayer(project.pcb, layer, base));
  }
  zip.file(`${base.replace(/[^a-zA-Z0-9_-]+/g, "_")}-PTH.drl`, exportExcellonDrill(project.pcb, "PTH"));
  zip.file(`${base.replace(/[^a-zA-Z0-9_-]+/g, "_")}-NPTH.drl`, exportExcellonDrill(project.pcb, "NPTH"));
  zip.file(`${base.replace(/[^a-zA-Z0-9_-]+/g, "_")}-pos.csv`, exportPickAndPlaceCsv(project.pcb));
  zip.file(`${base.replace(/[^a-zA-Z0-9_-]+/g, "_")}-bom.csv`, exportBoardBomCsv(project.pcb));
  return zip.generateAsync({ type: "blob" });
}
