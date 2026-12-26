import type { Guide, GuidePart, GuideStep, GuideWiringRow } from "../schema";
import { lookupPinout } from "../pinouts";
import type { DiagramScene, SceneElement } from "./types";

export const DIAGRAM_CAPTION =
  "Schematic-style diagram generated for this guide. Verify against the datasheets before powering.";

const WIRE_STYLE_BY_ROLE: Record<string, { color: string; dash?: number[]; label: string }> = {
  power: { color: "#DC2626", label: "PWR" },
  ground: { color: "#111827", dash: [6, 3], label: "GND" },
  signal: { color: "#EA580C", dash: [3, 2], label: "SIG" },
  sig_a: { color: "#2563EB", dash: [3, 2], label: "SIG" },
  sig_b: { color: "#16A34A", dash: [8, 3, 2, 3], label: "DAT" },
  sig_c: { color: "#9333EA", dash: [2, 2], label: "CTL" },
  sig_d: { color: "#0891B2", label: "BUS" },
  sig_e: { color: "#DB2777", dash: [5, 2], label: "PWM" },
  sig_f: { color: "#CA8A04", dash: [4, 2], label: "EN" },
};

function classifyWire(row: GuideWiringRow, idx: number): { color: string; dash?: number[]; label: string } {
  if (row.role && WIRE_STYLE_BY_ROLE[row.role]) {
    return WIRE_STYLE_BY_ROLE[row.role]!;
  }
  const pins = `${row.fromPin} ${row.toPin} ${row.wireColour ?? ""}`.toLowerCase();
  if (/\b(gnd|ground|0v|black|-)\b/.test(pins)) return WIRE_STYLE_BY_ROLE.ground!;
  if (/\b(vcc|5v|3v3|3\.3v|12v|\+12v|vin|vm|power|red|\+)\b/.test(pins)) return WIRE_STYLE_BY_ROLE.power!;
  const sigKeys = ["sig_a", "sig_b", "sig_c", "sig_d", "sig_e", "sig_f"] as const;
  return WIRE_STYLE_BY_ROLE[sigKeys[idx % sigKeys.length]!]!;
}

function resolveStepWireIndices(guide: Guide, step: GuideStep): number[] {
  const indices = new Set<number>(step.diagram.wiringIndices ?? []);
  if (step.diagram.wires && step.diagram.wires.length > 0) {
    const idToIdx = new Map<string, number>();
    guide.wiringTable.forEach((w, idx) => {
      if (w.id) idToIdx.set(w.id, idx);
    });
    for (const wid of step.diagram.wires) {
      const idx = idToIdx.get(wid);
      if (idx !== undefined) indices.add(idx);
    }
  }
  guide.wiringTable.forEach((row, idx) => {
    if (row.stepN === step.n) indices.add(idx);
  });
  return Array.from(indices).filter((i) => i >= 0 && i < guide.wiringTable.length);
}

/**
 * Collects wiring indices up to `step.n` for cumulative connection diagrams.
 */
function getCumulativeWiringIndices(guide: Guide, step: GuideStep): {
  earlier: number[];
  current: number[];
} {
  const currentSet = new Set<number>(resolveStepWireIndices(guide, step));
  const earlierSet = new Set<number>();

  for (const s of guide.steps) {
    if (s.n < step.n) {
      for (const idx of resolveStepWireIndices(guide, s)) {
        if (!currentSet.has(idx)) earlierSet.add(idx);
      }
    }
  }

  // If this is the synthetic full-overview step (n > guide.steps.length), include all wires
  if (step.n > guide.steps.length && guide.wiringTable.length > 0) {
    guide.wiringTable.forEach((_, idx) => currentSet.add(idx));
  }

  return {
    earlier: Array.from(earlierSet),
    current: Array.from(currentSet),
  };
}

type ColumnRole = "load" | "middle" | "sensor" | "power";

function classifyPartColumn(partKey: string, parts: GuidePart[]): ColumnRole {
  const matched = parts.find(
    (p) =>
      p.id?.toLowerCase() === partKey.toLowerCase() ||
      p.name.toLowerCase() === partKey.toLowerCase()
  );
  const text = `${partKey} ${matched?.name ?? ""} ${matched?.role ?? ""}`.toLowerCase();
  if (/\b(batt|18650|lipo|li-ion|power|supply|adapter|buck|boost)\b/.test(text)) return "power";
  if (/\b(motor|servo|led|buzzer|relay|solenoid|pump|fan|wheel|actuator)\b/.test(text)) return "load";
  if (/\b(sensor|hc-sr04|hcsr04|dht|ultrasonic|ir|ldr|bmp|mpu|gps|oled|lcd|display)\b/.test(text)) return "sensor";
  return "middle";
}

function buildConnectionScene(guide: Guide, step: GuideStep): DiagramScene {
  const width = 860;
  const elements: SceneElement[] = [];
  const { earlier, current } = getCumulativeWiringIndices(guide, step);
  const allIndices = [...earlier, ...current];
  const unverifiedParts: string[] = [];

  const isOverview = step.n > guide.steps.length;
  const caption = isOverview
    ? DIAGRAM_CAPTION
    : `After step ${step.n}: this is how your wiring looks now. Schematic-style diagram, not a photo.`;

  // Gather all wired parts (or fallback to all parts on step 1 if no wires yet)
  const partMap = new Map<string, Set<string>>();
  for (const w of guide.wiringTable) {
    if (!partMap.has(w.fromPart)) partMap.set(w.fromPart, new Set());
    if (!partMap.has(w.toPart)) partMap.set(w.toPart, new Set());
    partMap.get(w.fromPart)!.add(w.fromPin);
    partMap.get(w.toPart)!.add(w.toPin);
  }

  if (partMap.size === 0) {
    return buildFallbackBoxScene(step, "connection", "No wiring connections in this guide.", caption);
  }

  const partKeys = Array.from(partMap.keys());
  const byCol: Record<ColumnRole, string[]> = {
    load: [],
    middle: [],
    sensor: [],
    power: [],
  };
  for (const key of partKeys) {
    byCol[classifyPartColumn(key, guide.parts)].push(key);
  }

  const colX: Record<ColumnRole, number> = {
    load: 16,
    middle: 220,
    sensor: 660,
    power: 310,
  };
  const colW: Record<ColumnRole, number> = {
    load: 130,
    middle: 165,
    sensor: 175,
    power: 220,
  };

  interface PinAnchor {
    x: number;
    y: number;
    side: "left" | "right" | "top";
  }
  const pinAnchors = new Map<string, PinAnchor>();
  let maxTopBottom = 180;

  // Layout loads, middle (spread horizontally if multiple middle parts like Driver + MCU), sensors
  const middleParts = byCol.middle;
  const placeBox = (
    key: string,
    x: number,
    y: number,
    w: number,
    pinSide: "left" | "right" | "top",
    fill: string
  ): number => {
    const matched = guide.parts.find(
      (p) => p.id?.toLowerCase() === key.toLowerCase() || p.name.toLowerCase() === key.toLowerCase()
    );
    const displayName = matched ? matched.name : key;
    const usedPins = Array.from(partMap.get(key) ?? []);
    const pinout = lookupPinout(matched?.sku ?? displayName, usedPins);
    if (!pinout.verified) unverifiedParts.push(displayName);

    const headerH = pinout.verified ? 26 : 36;
    const pinRowH = 22;
    const h = pinSide === "top" ? 52 : headerH + Math.max(1, usedPins.length) * pinRowH + 10;

    elements.push({
      kind: "rect",
      x,
      y,
      w,
      h,
      rx: 8,
      fill,
      stroke: pinout.verified ? "#334155" : "#D97706",
      strokeWidth: 1.5,
    });
    elements.push({
      kind: "text",
      x: x + w / 2,
      y: y + 16,
      text: displayName.slice(0, 22),
      size: 10,
      color: "#0F172A",
      weight: "bold",
      anchor: "middle",
    });
    if (!pinout.verified) {
      elements.push({
        kind: "text",
        x: x + w / 2,
        y: y + 29,
        text: "Pinout not verified, check datasheet",
        size: 7.5,
        color: "#B45309",
        anchor: "middle",
      });
    }

    usedPins.forEach((pin, idx) => {
      if (pinSide === "top") {
        const px = x + ((idx + 1) / (usedPins.length + 1)) * w;
        const py = y;
        pinAnchors.set(`${key}::${pin}`, { x: px, y: py, side: "top" });
        elements.push({
          kind: "circle",
          cx: px,
          cy: py,
          r: 4,
          fill: "#FFFFFF",
          stroke: "#0F172A",
          strokeWidth: 1.5,
        });
        elements.push({
          kind: "text",
          x: px,
          y: py + 32,
          text: pin.slice(0, 10),
          size: 9.5,
          color: "#0F172A",
          weight: "bold",
          anchor: "middle",
        });
      } else {
        const py = y + headerH + 14 + idx * pinRowH;
        const px = pinSide === "right" ? x + w : x;
        pinAnchors.set(`${key}::${pin}`, { x: px, y: py, side: pinSide });
        elements.push({
          kind: "circle",
          cx: px,
          cy: py,
          r: 4,
          fill: "#FFFFFF",
          stroke: "#0F172A",
          strokeWidth: 1.5,
        });
        elements.push({
          kind: "text",
          x: pinSide === "right" ? px - 8 : px + 8,
          y: py + 3.5,
          text: pin.slice(0, 14),
          size: 9,
          color: "#334155",
          anchor: pinSide === "right" ? "end" : "start",
        });
      }
    });

    maxTopBottom = Math.max(maxTopBottom, y + h);
    return y + h + 16;
  };

  let ly = 42;
  for (const k of byCol.load) ly = placeBox(k, colX.load, ly, colW.load, "right", "#FFF7ED");

  // Middle parts placed side-by-side if 2 (e.g. Driver + MCU), stacked if >2
  middleParts.forEach((k, idx) => {
    const mx = middleParts.length === 2 ? (idx === 0 ? 200 : 440) : 320;
    const my = middleParts.length > 2 ? 42 + idx * 140 : 42;
    const side: "left" | "right" = idx === 0 && middleParts.length === 2 ? "right" : "left";
    placeBox(k, mx, my, colW.middle, side, idx === 0 ? "#EEF2FF" : "#ECFEFF");
  });

  let sy = 42;
  for (const k of byCol.sensor) sy = placeBox(k, colX.sensor, sy, colW.sensor, "left", "#F0FDF4");

  // Power boxes at bottom
  const powerY = maxTopBottom + 36;
  byCol.power.forEach((k, idx) => {
    placeBox(k, 220 + idx * 240, powerY, colW.power, "top", "#FEFCE8");
  });

  // Route cumulative wires (dimmed earlier first, then highlighted current on top)
  const drawWire = (wIdx: number, isCurrent: boolean, laneIdx: number) => {
    const row = guide.wiringTable[wIdx]!;
    const a = pinAnchors.get(`${row.fromPart}::${row.fromPin}`);
    const b = pinAnchors.get(`${row.toPart}::${row.toPin}`);
    if (!a || !b) return;

    const style = classifyWire(row, wIdx);
    const midX = (a.x + b.x) / 2 + ((laneIdx % 5) - 2) * 8;
    const pts: [number, number][] =
      a.side === "top" || b.side === "top"
        ? [
            [a.x, a.y],
            [a.x, Math.min(a.y, b.y) - 18 - (laneIdx % 4) * 6],
            [b.x, Math.min(a.y, b.y) - 18 - (laneIdx % 4) * 6],
            [b.x, b.y],
          ]
        : [
            [a.x, a.y],
            [midX, a.y],
            [midX, b.y],
            [b.x, b.y],
          ];

    if (isCurrent) {
      elements.push({
        kind: "polyline",
        points: pts,
        stroke: "#FDE047",
        strokeWidth: 7.5,
        opacity: 0.78,
      });
      elements.push({
        kind: "polyline",
        points: pts,
        stroke: style.color,
        strokeWidth: 2.8,
        dash: style.dash,
        opacity: 1,
      });
    } else {
      elements.push({
        kind: "polyline",
        points: pts,
        stroke: style.color,
        strokeWidth: 1.8,
        dash: style.dash,
        opacity: 0.4,
      });
    }
  };

  earlier.forEach((wIdx, i) => drawWire(wIdx, false, i));
  current.forEach((wIdx, i) => drawWire(wIdx, true, earlier.length + i));

  const bottomY = maxTopBottom + 24;
  elements.push({
    kind: "text",
    x: 16,
    y: bottomY,
    text: `Power=Red  |  Ground=Black  |  Signal=Coloured  |  Highlighted (${current.length}) = Added this step  |  Dimmed (${earlier.length}) = Earlier steps`,
    size: 8.5,
    color: "#334155",
  });

  const height = bottomY + 26;
  elements.push({
    kind: "text",
    x: 16,
    y: height - 8,
    text: caption,
    size: 8.5,
    color: "#475569",
  });

  return {
    width,
    height,
    title: step.diagram.title,
    caption,
    diagramType: "connection",
    elements: [buildHeaderElement(width, step.diagram.title), ...elements],
    meta: {
      activeWireCount: current.length,
      dimmedWireCount: earlier.length,
      unverifiedParts,
    },
  };
}

function buildLayoutOrFlowScene(step: GuideStep, kind: "layout" | "flow"): DiagramScene {
  const width = 860;
  const nodes = step.diagram.nodes ?? [];
  const edges = step.diagram.edges ?? [];
  const caption = `After step ${step.n}: this is how your wiring looks now. Schematic-style diagram, not a photo.`;
  if (nodes.length === 0) {
    return buildFallbackBoxScene(step, kind, "Block diagram", caption);
  }

  const elements: SceneElement[] = [buildHeaderElement(width, step.diagram.title)];
  const cols = Math.min(3, Math.max(1, nodes.length));
  const boxW = 200;
  const boxH = 58;
  const gapX = 48;
  const gapY = 44;
  const startX = (width - (cols * boxW + (cols - 1) * gapX)) / 2;

  const nodeCenters = new Map<string, { cx: number; cy: number }>();

  nodes.forEach((node, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = startX + col * (boxW + gapX);
    const y = 54 + row * (boxH + gapY);
    nodeCenters.set(node.id, { cx: x + boxW / 2, cy: y + boxH / 2 });

    elements.push({
      kind: "rect",
      x,
      y,
      w: boxW,
      h: boxH,
      rx: kind === "flow" ? 14 : 6,
      fill: "#F8FAFC",
      stroke: "#4F46E5",
      strokeWidth: 1.5,
    });
    elements.push({
      kind: "text",
      x: x + boxW / 2,
      y: y + 25,
      text: node.label.slice(0, 26),
      size: 10.5,
      color: "#0F172A",
      weight: "bold",
      anchor: "middle",
    });
    if (node.sublabel) {
      elements.push({
        kind: "text",
        x: x + boxW / 2,
        y: y + 42,
        text: node.sublabel.slice(0, 30),
        size: 8.5,
        color: "#475569",
        anchor: "middle",
      });
    }
  });

  edges.forEach((edge) => {
    const from = nodeCenters.get(edge.from);
    const to = nodeCenters.get(edge.to);
    if (!from || !to) return;
    elements.push({
      kind: "polyline",
      points: [
        [from.cx, from.cy + boxH / 2],
        [from.cx, from.cy + boxH / 2 + 12],
        [to.cx, to.cy - boxH / 2 - 12],
        [to.cx, to.cy - boxH / 2],
      ],
      stroke: "#334155",
      strokeWidth: 1.5,
      dash: edge.style === "dashed" ? [5, 3] : undefined,
    });
  });

  const rows = Math.ceil(nodes.length / cols);
  const height = 54 + rows * (boxH + gapY) + 32;
  elements.push({
    kind: "text",
    x: 16,
    y: height - 8,
    text: caption,
    size: 8.5,
    color: "#64748B",
  });

  return {
    width,
    height,
    title: step.diagram.title,
    caption,
    diagramType: kind,
    elements,
    meta: { activeWireCount: 0, dimmedWireCount: 0, unverifiedParts: [] },
  };
}

function buildAssemblyScene(step: GuideStep): DiagramScene {
  const width = 860;
  const callouts = step.diagram.callouts ?? [];
  const caption = `Step ${step.n}: mechanical layout & placement check. Verify fit before tightening fasteners.`;
  if (callouts.length === 0) {
    return buildFallbackBoxScene(step, "assembly", step.title || "Assembly placement", caption);
  }

  const elements: SceneElement[] = [buildHeaderElement(width, step.diagram.title)];
  const rowH = 38;
  callouts.forEach((c, idx) => {
    const y = 52 + idx * rowH;
    elements.push({
      kind: "rect",
      x: 40,
      y,
      w: 190,
      h: 28,
      rx: 4,
      fill: "#E2E8F0",
      stroke: "#475569",
      strokeWidth: 1.2,
    });
    elements.push({
      kind: "line",
      x1: 230,
      y1: y + 14,
      x2: 300,
      y2: y + 14,
      stroke: "#6366F1",
      strokeWidth: 1.2,
      dash: [4, 3],
    });
    elements.push({ kind: "circle", cx: 314, cy: y + 14, r: 11, fill: "#4F46E5" });
    elements.push({
      kind: "text",
      x: 314,
      y: y + 18,
      text: String(c.n),
      size: 10,
      color: "#FFFFFF",
      weight: "bold",
      anchor: "middle",
    });
    elements.push({
      kind: "text",
      x: 336,
      y: y + 14,
      text: c.label.slice(0, 54),
      size: 10.5,
      color: "#0F172A",
      weight: "bold",
    });
  });

  const height = 52 + callouts.length * rowH + 34;
  elements.push({
    kind: "text",
    x: 16,
    y: height - 8,
    text: caption,
    size: 8.5,
    color: "#64748B",
  });

  return {
    width,
    height,
    title: step.diagram.title,
    caption,
    diagramType: "assembly",
    elements,
    meta: { activeWireCount: 0, dimmedWireCount: 0, unverifiedParts: [] },
  };
}

function buildSignalScene(step: GuideStep): DiagramScene {
  const width = 860;
  const signals = step.diagram.signals ?? [];
  const caption = `After step ${step.n}: this is how your wiring looks now. Schematic-style diagram, not a photo.`;
  if (signals.length === 0) {
    return buildFallbackBoxScene(step, "signal", "Signal timing diagram", caption);
  }

  const elements: SceneElement[] = [buildHeaderElement(width, step.diagram.title)];
  const traceLeft = 180;
  const traceW = 620;
  const rowH = 44;

  signals.forEach((sig, idx) => {
    const baseY = 60 + idx * rowH;
    elements.push({
      kind: "text",
      x: 16,
      y: baseY + 14,
      text: sig.name.slice(0, 22),
      size: 10,
      color: "#0F172A",
      weight: "bold",
    });
    const bits = sig.pattern.replace(/[^01]/g, "").split("");
    const seq = bits.length > 0 ? bits : ["0", "1", "0", "1", "0", "1", "0", "1"];
    const stepW = traceW / seq.length;
    const pts: [number, number][] = [];
    seq.forEach((b, bIdx) => {
      const x0 = traceLeft + bIdx * stepW;
      const x1 = x0 + stepW;
      const y = b === "1" ? baseY : baseY + 20;
      pts.push([x0, y], [x1, y]);
    });
    elements.push({ kind: "polyline", points: pts, stroke: "#2563EB", strokeWidth: 2 });
  });

  const height = 60 + signals.length * rowH + 34;
  elements.push({
    kind: "text",
    x: 16,
    y: height - 8,
    text: caption,
    size: 8.5,
    color: "#64748B",
  });

  return {
    width,
    height,
    title: step.diagram.title,
    caption,
    diagramType: "signal",
    elements,
    meta: { activeWireCount: 0, dimmedWireCount: 0, unverifiedParts: [] },
  };
}

function buildFallbackBoxScene(
  step: GuideStep,
  diagramType: string,
  note: string,
  caption: string
): DiagramScene {
  const width = 860;
  const height = 130;
  return {
    width,
    height,
    title: step.diagram.title,
    caption,
    diagramType,
    elements: [
      buildHeaderElement(width, step.diagram.title),
      {
        kind: "rect",
        x: 16,
        y: 48,
        w: width - 32,
        h: 42,
        rx: 6,
        fill: "#F8FAFC",
        stroke: "#CBD5E1",
        strokeWidth: 1,
      },
      {
        kind: "text",
        x: width / 2,
        y: 73,
        text: note,
        size: 10,
        color: "#334155",
        anchor: "middle",
      },
      {
        kind: "text",
        x: 16,
        y: height - 8,
        text: caption,
        size: 8.5,
        color: "#64748B",
      },
    ],
    meta: { activeWireCount: 0, dimmedWireCount: 0, unverifiedParts: [] },
  };
}

function buildHeaderElement(width: number, title: string): SceneElement {
  return {
    kind: "text",
    x: 16,
    y: 26,
    text: title.slice(0, 76),
    size: 12,
    color: "#0F172A",
    weight: "bold",
  };
}

export function buildDiagramScene(guide: Guide, step: GuideStep): DiagramScene {
  switch (step.diagram.type) {
    case "connection":
      return buildConnectionScene(guide, step);
    case "layout":
      return buildLayoutOrFlowScene(step, "layout");
    case "flow":
      return buildLayoutOrFlowScene(step, "flow");
    case "assembly":
      return buildAssemblyScene(step);
    case "signal":
      return buildSignalScene(step);
    default:
      return buildConnectionScene(guide, step);
  }
}
