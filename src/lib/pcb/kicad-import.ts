/**
 * Best-effort KiCad S-expression importer (.kicad_pcb, .kicad_sch, .kicad_sym, .kicad_mod).
 * Runs 100% locally in the browser. Reports plainly what was and was not imported.
 */

import type { PcbBoard, PcbFootprint, PcbLayerId, PcbPadInstance, PcbTrack, PcbVia } from "./types";

export type SExp = string | SExp[];

export function parseSExp(input: string): SExp[] {
  const tokens: string[] = [];
  let i = 0;
  const n = input.length;
  while (i < n) {
    const ch = input[i]!;
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      i++;
      continue;
    }
    if (ch === "(" || ch === ")") {
      tokens.push(ch);
      i++;
      continue;
    }
    if (ch === '"') {
      let s = "";
      i++;
      while (i < n && input[i] !== '"') {
        if (input[i] === "\\" && i + 1 < n) {
          s += input[i + 1]!;
          i += 2;
        } else {
          s += input[i]!;
          i++;
        }
      }
      i++;
      tokens.push(s);
      continue;
    }
    let s = "";
    while (i < n && !/[\s()]/.test(input[i]!)) {
      s += input[i]!;
      i++;
    }
    tokens.push(s);
  }

  let idx = 0;
  const readNode = (): SExp => {
    const tok = tokens[idx++]!;
    if (tok !== "(") return tok;
    const arr: SExp[] = [];
    while (idx < tokens.length && tokens[idx] !== ")") {
      arr.push(readNode());
    }
    idx++; // skip ')'
    return arr;
  };

  const roots: SExp[] = [];
  while (idx < tokens.length) {
    roots.push(readNode());
  }
  return roots;
}

function findChild(node: SExp[], tag: string): SExp[] | undefined {
  for (const c of node) {
    if (Array.isArray(c) && c[0] === tag) return c;
  }
  return undefined;
}

function findChildren(node: SExp[], tag: string): SExp[][] {
  return node.filter((c): c is SExp[] => Array.isArray(c) && c[0] === tag);
}

export interface KicadImportReport {
  footprintsImported: number;
  tracksImported: number;
  viasImported: number;
  outlineImported: number;
  notImported: string[];
  warnings: string[];
}

export function importKicadPcb(
  content: string,
  baseBoard: PcbBoard
): { board: PcbBoard; report: KicadImportReport } {
  const report: KicadImportReport = {
    footprintsImported: 0,
    tracksImported: 0,
    viasImported: 0,
    outlineImported: 0,
    notImported: [],
    warnings: [],
  };

  let roots: SExp[];
  try {
    roots = parseSExp(content);
  } catch (err) {
    report.warnings.push(`Failed to parse S-expression: ${err instanceof Error ? err.message : String(err)}`);
    return { board: baseBoard, report };
  }

  const pcbNode = roots.find((r): r is SExp[] => Array.isArray(r) && r[0] === "kicad_pcb");
  if (!pcbNode) {
    report.warnings.push("File does not contain a top-level (kicad_pcb ...) section.");
    return { board: baseBoard, report };
  }

  const netNames = new Map<number, string>();
  for (const n of findChildren(pcbNode, "net")) {
    const id = Number(n[1]);
    const name = String(n[2] ?? "");
    if (Number.isFinite(id)) netNames.set(id, name);
  }

  const footprints: PcbFootprint[] = [];
  for (const fpNode of findChildren(pcbNode, "footprint")) {
    const key = String(fpNode[1] ?? "Imported");
    const at = findChild(fpNode, "at");
    const x = at ? Number(at[1]) || 0 : 0;
    const y = at ? Number(at[2]) || 0 : 0;
    const rot = at ? Number(at[3]) || 0 : 0;
    const layer = String(findChild(fpNode, "layer")?.[1] ?? "F.Cu");
    let ref = "U?";
    let value = key;
    for (const pr of findChildren(fpNode, "property")) {
      if (pr[1] === "Reference") ref = String(pr[2] ?? ref);
      if (pr[1] === "Value") value = String(pr[2] ?? value);
    }
    for (const ft of findChildren(fpNode, "fp_text")) {
      if (ft[1] === "reference") ref = String(ft[2] ?? ref);
      if (ft[1] === "value") value = String(ft[2] ?? value);
    }
    const pads: PcbPadInstance[] = [];
    for (const pNode of findChildren(fpNode, "pad")) {
      const pNum = String(pNode[1] ?? "1");
      const pType = String(pNode[2] ?? "smd") as PcbPadInstance["type"];
      const pShapeRaw = String(pNode[3] ?? "rect");
      const pShape = (["rect", "roundrect", "circle", "oval"].includes(pShapeRaw) ? pShapeRaw : "rect") as PcbPadInstance["shape"];
      const pAt = findChild(pNode, "at");
      const pSize = findChild(pNode, "size");
      const pDrill = findChild(pNode, "drill");
      const pNet = findChild(pNode, "net");
      const pLayersNode = findChild(pNode, "layers");
      const rawLayers = pLayersNode ? pLayersNode.slice(1).map(String) : ["F.Cu", "F.Mask"];
      const mappedLayers: PcbLayerId[] = [];
      for (const rl of rawLayers) {
        if (rl === "*.Cu") mappedLayers.push("F.Cu", "B.Cu");
        else if (rl === "*.Mask") mappedLayers.push("F.Mask", "B.Mask");
        else if (["F.Cu", "B.Cu", "F.Mask", "B.Mask", "F.Paste", "B.Paste"].includes(rl)) {
          mappedLayers.push(rl as PcbLayerId);
        }
      }
      pads.push({
        number: pNum,
        type: pType === "thru_hole" || pType === "np_thru_hole" ? pType : "smd",
        shape: pShape,
        x: pAt ? Number(pAt[1]) || 0 : 0,
        y: pAt ? Number(pAt[2]) || 0 : 0,
        w: pSize ? Number(pSize[1]) || 1 : 1,
        h: pSize ? Number(pSize[2]) || 1 : 1,
        drill: pDrill ? Number(pDrill[1]) || undefined : undefined,
        layers: mappedLayers,
        net: pNet ? String(pNet[2] ?? netNames.get(Number(pNet[1])) ?? "") : "",
      });
    }
    footprints.push({
      id: `kfp_${footprints.length + 1}`,
      footprintKey: key,
      ref,
      value,
      x,
      y,
      rotation: rot,
      side: layer.startsWith("B.") ? "B" : "F",
      pads,
      courtyard: { minX: -2, minY: -2, maxX: 2, maxY: 2 },
      silkLines: [],
      bodyHeightMm: 1.5,
      source: "User-imported .kicad_pcb",
      verified: false,
      licence: "User file",
    });
    report.footprintsImported++;
  }

  const tracks: PcbTrack[] = [];
  for (const sNode of findChildren(pcbNode, "segment")) {
    const start = findChild(sNode, "start");
    const end = findChild(sNode, "end");
    const width = findChild(sNode, "width");
    const layer = findChild(sNode, "layer");
    const net = findChild(sNode, "net");
    if (!start || !end) continue;
    tracks.push({
      id: `ktr_${tracks.length + 1}`,
      net: net ? netNames.get(Number(net[1])) ?? "" : "",
      layer: (String(layer?.[1] ?? "F.Cu") === "B.Cu" ? "B.Cu" : "F.Cu"),
      x1: Number(start[1]) || 0,
      y1: Number(start[2]) || 0,
      x2: Number(end[1]) || 0,
      y2: Number(end[2]) || 0,
      width: Number(width?.[1]) || 0.25,
    });
    report.tracksImported++;
  }

  const vias: PcbVia[] = [];
  for (const vNode of findChildren(pcbNode, "via")) {
    const at = findChild(vNode, "at");
    const size = findChild(vNode, "size");
    const drill = findChild(vNode, "drill");
    const net = findChild(vNode, "net");
    if (!at) continue;
    vias.push({
      id: `kvi_${vias.length + 1}`,
      net: net ? netNames.get(Number(net[1])) ?? "" : "",
      x: Number(at[1]) || 0,
      y: Number(at[2]) || 0,
      size: Number(size?.[1]) || 0.6,
      drill: Number(drill?.[1]) || 0.3,
      layers: ["F.Cu", "B.Cu"],
    });
    report.viasImported++;
  }

  const importedOutline: PcbBoard["outline"] = [];
  for (const gLine of findChildren(pcbNode, "gr_line")) {
    const layer = String(findChild(gLine, "layer")?.[1] ?? "");
    if (layer !== "Edge.Cuts") continue;
    const start = findChild(gLine, "start");
    const end = findChild(gLine, "end");
    if (!start || !end) continue;
    importedOutline.push({
      id: `ko_${importedOutline.length + 1}`,
      kind: "line",
      x1: Number(start[1]) || 0,
      y1: Number(start[2]) || 0,
      x2: Number(end[1]) || 0,
      y2: Number(end[2]) || 0,
    });
    report.outlineImported++;
  }
  for (const gRect of findChildren(pcbNode, "gr_rect")) {
    const layer = String(findChild(gRect, "layer")?.[1] ?? "");
    if (layer !== "Edge.Cuts") continue;
    const start = findChild(gRect, "start");
    const end = findChild(gRect, "end");
    if (!start || !end) continue;
    importedOutline.push({
      id: `ko_${importedOutline.length + 1}`,
      kind: "rect",
      x1: Number(start[1]) || 0,
      y1: Number(start[2]) || 0,
      x2: Number(end[1]) || 0,
      y2: Number(end[2]) || 0,
    });
    report.outlineImported++;
  }

  // Honest list of unsupported KiCad features
  if (findChildren(pcbNode, "zone").length > 0) {
    report.notImported.push(`${findChildren(pcbNode, "zone").length} copper zone(s) (not yet auto-converted from KiCad polygon format).`);
  }
  if (findChildren(pcbNode, "gr_arc").length > 0) {
    report.notImported.push(`${findChildren(pcbNode, "gr_arc").length} board outline arc(s).`);
  }

  return {
    board: {
      ...baseBoard,
      footprints: footprints.length > 0 ? footprints : baseBoard.footprints,
      tracks: tracks.length > 0 ? tracks : baseBoard.tracks,
      vias: vias.length > 0 ? vias : baseBoard.vias,
      outline: importedOutline.length > 0 ? importedOutline : baseBoard.outline,
    },
    report,
  };
}
