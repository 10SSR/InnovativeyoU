export interface DxfLineEntity {
  layer: "VISIBLE" | "HIDDEN" | "CENTRE" | "DIMENSION";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface DxfTextEntity {
  layer: "TEXT" | "DIMENSION";
  x: number;
  y: number;
  height: number;
  text: string;
}

export interface DxfDocument {
  lines: DxfLineEntity[];
  texts: DxfTextEntity[];
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(3) : "0.000";
}

/**
 * Generates a standards-compliant ASCII DXF (AC1009 / R12) with named CAD layers:
 * VISIBLE, HIDDEN, CENTRE, DIMENSION, TEXT.
 */
export function exportDxfDocument(doc: DxfDocument): string {
  const out: string[] = [];

  out.push("0", "SECTION", "2", "HEADER");
  out.push("9", "$INSUNITS", "70", "4"); // 4 = millimetres
  out.push("0", "ENDSEC");

  out.push("0", "SECTION", "2", "TABLES");
  out.push("0", "TABLE", "2", "LTYPE", "70", "3");
  out.push("0", "LTYPE", "2", "CONTINUOUS", "70", "0", "3", "Solid line", "72", "65", "73", "0", "40", "0.0");
  out.push("0", "LTYPE", "2", "DASHED", "70", "0", "3", "Dashed __ __", "72", "65", "73", "2", "40", "6.0", "49", "4.0", "49", "-2.0");
  out.push("0", "LTYPE", "2", "CENTER", "70", "0", "3", "Center ____ _ ____", "72", "65", "73", "4", "40", "12.0", "49", "6.0", "49", "-2.0", "49", "2.0", "49", "-2.0");
  out.push("0", "ENDTAB");

  out.push("0", "TABLE", "2", "LAYER", "70", "5");
  out.push("0", "LAYER", "2", "VISIBLE", "70", "0", "62", "7", "6", "CONTINUOUS");
  out.push("0", "LAYER", "2", "HIDDEN", "70", "0", "62", "8", "6", "DASHED");
  out.push("0", "LAYER", "2", "CENTRE", "70", "0", "62", "2", "6", "CENTER");
  out.push("0", "LAYER", "2", "DIMENSION", "70", "0", "62", "5", "6", "CONTINUOUS");
  out.push("0", "LAYER", "2", "TEXT", "70", "0", "62", "7", "6", "CONTINUOUS");
  out.push("0", "ENDTAB");
  out.push("0", "ENDSEC");

  out.push("0", "SECTION", "2", "ENTITIES");
  for (const line of doc.lines) {
    out.push(
      "0",
      "LINE",
      "8",
      line.layer,
      "10",
      fmt(line.x1),
      "20",
      fmt(line.y1),
      "30",
      "0.0",
      "11",
      fmt(line.x2),
      "21",
      fmt(line.y2),
      "31",
      "0.0"
    );
  }
  for (const t of doc.texts) {
    out.push(
      "0",
      "TEXT",
      "8",
      t.layer,
      "10",
      fmt(t.x),
      "20",
      fmt(t.y),
      "30",
      "0.0",
      "40",
      fmt(Math.max(1, t.height)),
      "1",
      t.text.replace(/[\r\n]+/g, " ")
    );
  }
  out.push("0", "ENDSEC", "0", "EOF");
  return out.join("\n") + "\n";
}

/**
 * Independent minimal DXF reader for round-trip verification tests.
 */
export function parseDxfEntities(dxfText: string): {
  layers: Set<string>;
  lineCount: number;
  textCount: number;
  lines: DxfLineEntity[];
  texts: DxfTextEntity[];
} {
  const tokens = dxfText.split(/\r?\n/);
  const layers = new Set<string>();
  const lines: DxfLineEntity[] = [];
  const texts: DxfTextEntity[] = [];
  let inEntities = false;

  let i = 0;
  while (i + 1 < tokens.length) {
    const code = tokens[i]!.trim();
    const val = tokens[i + 1]!.trim();
    if (code === "2" && val === "ENTITIES") {
      inEntities = true;
      i += 2;
      continue;
    }
    if (inEntities && code === "0" && val === "ENDSEC") {
      break;
    }
    if (inEntities && code === "0" && val === "LINE") {
      i += 2;
      let layer = "VISIBLE";
      let x1 = 0, y1 = 0, x2 = 0, y2 = 0;
      while (i + 1 < tokens.length && tokens[i]!.trim() !== "0") {
        const c = tokens[i]!.trim();
        const v = tokens[i + 1]!.trim();
        if (c === "8") layer = v;
        else if (c === "10") x1 = Number(v);
        else if (c === "20") y1 = Number(v);
        else if (c === "11") x2 = Number(v);
        else if (c === "21") y2 = Number(v);
        i += 2;
      }
      layers.add(layer);
      lines.push({ layer: layer as DxfLineEntity["layer"], x1, y1, x2, y2 });
      continue;
    }
    if (inEntities && code === "0" && val === "TEXT") {
      i += 2;
      let layer = "TEXT";
      let x = 0, y = 0, height = 3;
      let text = "";
      while (i + 1 < tokens.length && tokens[i]!.trim() !== "0") {
        const c = tokens[i]!.trim();
        const v = tokens[i + 1]!.trim();
        if (c === "8") layer = v;
        else if (c === "10") x = Number(v);
        else if (c === "20") y = Number(v);
        else if (c === "40") height = Number(v);
        else if (c === "1") text = v;
        i += 2;
      }
      layers.add(layer);
      texts.push({ layer: layer as DxfTextEntity["layer"], x, y, height, text });
      continue;
    }
    i += 2;
  }

  return {
    layers,
    lineCount: lines.length,
    textCount: texts.length,
    lines,
    texts,
  };
}
