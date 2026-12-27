import type { Guide, GuidePart, GuideStep, GuideWiringRow } from "../schema";
import { lookupPinout } from "../pinouts";
import type { DiagramScene, SceneElement } from "./types";

export const DIAGRAM_CAPTION =
  "Schematic-style diagram generated from the wiring table. Verify pinouts against official datasheets before powering.";

const WIRE_STYLE_BY_ROLE: Record<string, { color: string; dash?: number[]; label: string }> = {
  power: { color: "#DC2626", label: "Power" },
  ground: { color: "#111827", dash: [6, 3], label: "Ground" },
  motor: { color: "#D97706", label: "Motor" },
  signal: { color: "#2563EB", dash: [3, 2], label: "Signal" },
  sig_a: { color: "#2563EB", label: "Signal" },
  sig_b: { color: "#059669", dash: [7, 3, 2, 3], label: "Data" },
  sig_c: { color: "#7C3AED", dash: [3, 2], label: "Control" },
  sig_d: { color: "#0891B2", label: "Bus" },
  sig_e: { color: "#DB2777", dash: [5, 2], label: "PWM" },
  sig_f: { color: "#EA580C", dash: [4, 2], label: "Enable" },
};

function classifyWire(row: GuideWiringRow, idx: number): { color: string; dash?: number[]; label: string } {
  const roleKey = (row.role ?? "").toLowerCase();
  if (roleKey && WIRE_STYLE_BY_ROLE[roleKey]) {
    return WIRE_STYLE_BY_ROLE[roleKey]!;
  }
  const pins = `${row.fromPin} ${row.toPin} ${row.wireColour ?? ""}`.toLowerCase();
  if (/\b(gnd|ground|0v|black|-)\b/.test(pins)) return WIRE_STYLE_BY_ROLE.ground!;
  if (/\b(vcc|5v|3v3|3\.3v|12v|\+12v|vin|vm|power|red|\+)\b/.test(pins)) return WIRE_STYLE_BY_ROLE.power!;
  if (/\b(out[1-4]|ao[12]|bo[12]|motor|m[12][+-]?)\b/.test(pins)) return WIRE_STYLE_BY_ROLE.motor!;
  const sigKeys = ["sig_a", "sig_b", "sig_c", "sig_d", "sig_e", "sig_f"] as const;
  return WIRE_STYLE_BY_ROLE[sigKeys[idx % sigKeys.length]!]!;
}

/**
 * Resolves a wiring part key/id/name to the human-readable part name from guide.parts.
 */
export function resolvePartDisplayName(partKey: string, parts: GuidePart[]): string {
  const keyLower = partKey.trim().toLowerCase();
  const matched = parts.find(
    (p) =>
      p.id?.toLowerCase() === keyLower ||
      p.name.toLowerCase() === keyLower
  );
  return matched ? matched.name : partKey;
}

function estimateTextWidth(text: string, fontSize: number): number {
  return Math.ceil(text.length * fontSize * 0.56);
}

function wrapLabel(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length <= 1 || text.length <= maxChars) return [text.trim()];
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if (`${cur} ${w}`.length <= maxChars) {
      cur = `${cur} ${w}`;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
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

  if (step.n > guide.steps.length && guide.wiringTable.length > 0) {
    guide.wiringTable.forEach((_, idx) => currentSet.add(idx));
  }

  return {
    earlier: Array.from(earlierSet),
    current: Array.from(currentSet),
  };
}

type ColumnRole = "load" | "driver" | "mcu" | "sensor" | "power";

function classifyPartColumn(partKey: string, parts: GuidePart[]): ColumnRole {
  const displayName = resolvePartDisplayName(partKey, parts);
  const matched = parts.find(
    (p) =>
      p.id?.toLowerCase() === partKey.toLowerCase() ||
      p.name.toLowerCase() === partKey.toLowerCase()
  );
  const text = `${partKey} ${displayName} ${matched?.role ?? ""}`.toLowerCase();
  if (/\b(batt|18650|lipo|li-ion|power|supply|adapter|buck|boost|switch|rocker)\b/.test(text)) return "power";
  if (/\b(motor|servo|led|buzzer|relay|solenoid|pump|fan|wheel|actuator)\b/.test(text)) return "load";
  if (/\b(l298n|tb6612|drv8833|driver|h-bridge|shifter|level\s+shifter|mosfet)\b/.test(text)) return "driver";
  if (/\b(sensor|hc-sr04|hcsr04|dht|ultrasonic|ir|ldr|bmp|mpu|gps|oled|lcd|display)\b/.test(text)) return "sensor";
  return "mcu";
}

function buildConnectionScene(guide: Guide, step: GuideStep): DiagramScene {
  const width = 920;
  const elements: SceneElement[] = [];
  const { earlier, current } = getCumulativeWiringIndices(guide, step);
  const unverifiedParts = new Set<string>();

  const isOverview = step.n > guide.steps.length;
  const caption = isOverview
    ? DIAGRAM_CAPTION
    : `After step ${step.n}: cumulative wiring schematic. Highlighted lines were added in this step.`;

  // Canonicalize part keys to display names for clean layout and zero internal ID leaks
  const partPins = new Map<string, Set<string>>();
  for (const w of guide.wiringTable) {
    const f = resolvePartDisplayName(w.fromPart, guide.parts);
    const t = resolvePartDisplayName(w.toPart, guide.parts);
    if (!partPins.has(f)) partPins.set(f, new Set());
    if (!partPins.has(t)) partPins.set(t, new Set());
    partPins.get(f)!.add(w.fromPin);
    partPins.get(t)!.add(w.toPin);
  }

  if (partPins.size === 0) {
    return buildInstructionFlowScene(step, "connection", caption);
  }

  const byCol: Record<ColumnRole, string[]> = {
    load: [],
    driver: [],
    mcu: [],
    sensor: [],
    power: [],
  };
  for (const name of partPins.keys()) {
    byCol[classifyPartColumn(name, guide.parts)].push(name);
  }

  interface PinAnchor {
    x: number;
    y: number;
    side: "left" | "right" | "top";
  }
  const pinAnchors = new Map<string, PinAnchor>();
  const pinUseCount = new Map<string, number>();
  for (const w of guide.wiringTable) {
    const fk = `${resolvePartDisplayName(w.fromPart, guide.parts)}::${w.fromPin}`;
    const tk = `${resolvePartDisplayName(w.toPart, guide.parts)}::${w.toPin}`;
    pinUseCount.set(fk, (pinUseCount.get(fk) ?? 0) + 1);
    pinUseCount.set(tk, (pinUseCount.get(tk) ?? 0) + 1);
  }

  const computeBoxWidth = (displayName: string, pins: string[], minW: number, maxW: number): number => {
    const nameLines = wrapLabel(displayName, 22);
    const widestTitle = Math.max(...nameLines.map((l) => estimateTextWidth(l, 9.5)), 0);
    const widestPin = Math.max(...pins.map((p) => estimateTextWidth(p, 8.5)), 0);
    return Math.min(maxW, Math.max(minW, Math.max(widestTitle + 28, widestPin * 2 + 44)));
  };

  let maxMainBottom = 140;

  const placeBox = (
    displayName: string,
    x: number,
    y: number,
    w: number,
    pinSide: "left" | "right" | "top",
    fill: string,
    stroke: string
  ): number => {
    const matched = guide.parts.find((p) => p.name.toLowerCase() === displayName.toLowerCase());
    const usedPins = Array.from(partPins.get(displayName) ?? []);
    const pinout = lookupPinout(matched?.sku ?? displayName, usedPins);
    if (!pinout.verified) unverifiedParts.add(displayName);

    const titleLines = wrapLabel(displayName, Math.max(14, Math.floor((w - 16) / 5.5)));
    const headerH = 12 + titleLines.length * 13;
    const pinRowH = 22;
    const h = pinSide === "top" ? Math.max(62, headerH + 28) : headerH + Math.max(1, usedPins.length) * pinRowH + 10;

    // Box background (subtle, clean border — never heavy yellow)
    elements.push({
      kind: "rect",
      x,
      y,
      w,
      h,
      rx: 7,
      fill,
      stroke,
      strokeWidth: 1.4,
    });
    // Header divider
    elements.push({
      kind: "line",
      x1: x + 1,
      y1: y + headerH,
      x2: x + w - 1,
      y2: y + headerH,
      stroke: "#CBD5E1",
      strokeWidth: 0.8,
    });

    // Wrapped title — zero truncation!
    titleLines.forEach((line, idx) => {
      elements.push({
        kind: "text",
        x: x + w / 2,
        y: y + 15 + idx * 12.5,
        text: line,
        size: 9.2,
        color: "#0F172A",
        weight: "bold",
        anchor: "middle",
      });
    });

    usedPins.forEach((pin, idx) => {
      if (pinSide === "top") {
        const px = x + ((idx + 1) / (usedPins.length + 1)) * w;
        const py = y;
        pinAnchors.set(`${displayName}::${pin}`, { x: px, y: py, side: "top" });
        elements.push({
          kind: "circle",
          cx: px,
          cy: py,
          r: 3.5,
          fill: "#FFFFFF",
          stroke: "#0F172A",
          strokeWidth: 1.4,
        });
        elements.push({
          kind: "text",
          x: px,
          y: py + headerH + 16,
          text: pin,
          size: 8.5,
          color: "#1E293B",
          weight: "bold",
          anchor: "middle",
        });
      } else {
        const py = y + headerH + 14 + idx * pinRowH;
        const px = pinSide === "right" ? x + w : x;
        pinAnchors.set(`${displayName}::${pin}`, { x: px, y: py, side: pinSide });
        elements.push({
          kind: "circle",
          cx: px,
          cy: py,
          r: 3.5,
          fill: "#FFFFFF",
          stroke: "#0F172A",
          strokeWidth: 1.4,
        });
        elements.push({
          kind: "text",
          x: pinSide === "right" ? px - 9 : px + 9,
          y: py + 3,
          text: pin,
          size: 8.4,
          color: "#334155",
          anchor: pinSide === "right" ? "end" : "start",
        });
      }
    });

    const bottom = y + h;
    if (pinSide !== "top") {
      maxMainBottom = Math.max(maxMainBottom, bottom);
    }
    return bottom;
  };

  // Dedicated horizontal bands with generous routing channels between columns
  let ly = 48;
  for (const name of byCol.load) {
    const w = computeBoxWidth(name, Array.from(partPins.get(name) ?? []), 128, 160);
    ly = placeBox(name, 20, ly, w, "right", "#FFF7ED", "#EA580C") + 18;
  }

  let dy = 48;
  for (const name of byCol.driver) {
    const w = computeBoxWidth(name, Array.from(partPins.get(name) ?? []), 156, 185);
    dy = placeBox(name, 232, dy, w, "right", "#EEF2FF", "#4F46E5") + 18;
  }

  let my = 48;
  for (const name of byCol.mcu) {
    const w = computeBoxWidth(name, Array.from(partPins.get(name) ?? []), 160, 188);
    my = placeBox(name, 480, my, w, "left", "#ECFEFF", "#0891B2") + 18;
  }

  let sy = 48;
  for (const name of byCol.sensor) {
    const w = computeBoxWidth(name, Array.from(partPins.get(name) ?? []), 156, 185);
    sy = placeBox(name, 718, sy, w, "left", "#F0FDF4", "#059669") + 18;
  }

  // Power & switch band strictly BELOW main boxes + routing channel (zero overlap!)
  const powerY = maxMainBottom + 44;
  let maxPowerBottom = powerY;
  const powerGap = 24;
  const totalPowerCount = Math.max(1, byCol.power.length);
  const powerBoxW = Math.min(220, Math.floor((width - 120 - (totalPowerCount - 1) * powerGap) / totalPowerCount));
  const powerStartX = (width - (byCol.power.length * powerBoxW + Math.max(0, byCol.power.length - 1) * powerGap)) / 2;

  byCol.power.forEach((name, idx) => {
    const px = powerStartX + idx * (powerBoxW + powerGap);
    const bot = placeBox(name, px, powerY, powerBoxW, "top", "#FEFCE8", "#CA8A04");
    maxPowerBottom = Math.max(maxPowerBottom, bot);
  });

  // Orthogonal routing in dedicated channels (earlier dimmed first, current soft highlight BEHIND wire)
  const wireBackElements: SceneElement[] = [];
  const wireFrontElements: SceneElement[] = [];
  const drawnDots = new Set<string>();

  const drawWire = (wIdx: number, isCurrent: boolean, laneIdx: number) => {
    const row = guide.wiringTable[wIdx]!;
    const fName = resolvePartDisplayName(row.fromPart, guide.parts);
    const tName = resolvePartDisplayName(row.toPart, guide.parts);
    const a = pinAnchors.get(`${fName}::${row.fromPin}`);
    const b = pinAnchors.get(`${tName}::${row.toPin}`);
    if (!a || !b) return;

    const style = classifyWire(row, wIdx);
    const laneOffset = ((laneIdx % 7) - 3) * 6;
    let pts: [number, number][];

    if (a.side === "top" || b.side === "top") {
      const busY = maxMainBottom + 18 + ((laneIdx % 4) * 5);
      pts = [
        [a.x, a.y],
        [a.x, busY],
        [b.x, busY],
        [b.x, b.y],
      ];
    } else if (Math.abs(a.x - b.x) < 12) {
      const sideX = a.side === "right" ? a.x + 18 + (laneIdx % 5) * 6 : a.x - 18 - (laneIdx % 5) * 6;
      pts = [
        [a.x, a.y],
        [sideX, a.y],
        [sideX, b.y],
        [b.x, b.y],
      ];
    } else {
      const channelX = (a.x + b.x) / 2 + laneOffset;
      pts = [
        [a.x, a.y],
        [channelX, a.y],
        [channelX, b.y],
        [b.x, b.y],
      ];
    }

    if (isCurrent) {
      // Soft halo strictly BEHIND the wire (never covers the wire!)
      wireBackElements.push({
        kind: "polyline",
        points: pts,
        stroke: "#FEF08A",
        strokeWidth: 5.5,
        opacity: 0.55,
      });
      wireFrontElements.push({
        kind: "polyline",
        points: pts,
        stroke: style.color,
        strokeWidth: 2,
        dash: style.dash,
        opacity: 1,
      });
    } else {
      wireFrontElements.push({
        kind: "polyline",
        points: pts,
        stroke: style.color,
        strokeWidth: 1.4,
        dash: style.dash,
        opacity: 0.35,
      });
    }

    // Junction dots where multiple wires share a pin
    for (const [key, anchor] of [
      [`${fName}::${row.fromPin}`, a],
      [`${tName}::${row.toPin}`, b],
    ] as const) {
      if ((pinUseCount.get(key) ?? 0) > 1 && !drawnDots.has(key)) {
        drawnDots.add(key);
        wireFrontElements.push({
          kind: "circle",
          cx: anchor.x,
          cy: anchor.y,
          r: 2.5,
          fill: "#0F172A",
        });
      }
    }
  };

  earlier.forEach((wIdx, i) => drawWire(wIdx, false, i));
  current.forEach((wIdx, i) => drawWire(wIdx, true, earlier.length + i));

  // Legend strictly BELOW all power boxes (zero text-over-box collisions)
  const legendTopY = (byCol.power.length > 0 ? maxPowerBottom : maxMainBottom) + 22;
  const legendLines: string[] = [
    `Wire colours: Red = Power  |  Black dashed = Ground  |  Amber = Motor  |  Blue/Green/Purple = Signals  |  Soft yellow halo = Added this step (${current.length})  |  Dimmed = Earlier (${earlier.length})`,
  ];
  if (unverifiedParts.size > 0) {
    legendLines.push(`Check datasheet pinouts before wiring: ${Array.from(unverifiedParts).join(", ")}.`);
  }

  elements.push({
    kind: "line",
    x1: 20,
    y1: legendTopY - 10,
    x2: width - 20,
    y2: legendTopY - 10,
    stroke: "#CBD5E1",
    strokeWidth: 0.8,
  });

  legendLines.forEach((line, idx) => {
    elements.push({
      kind: "text",
      x: 20,
      y: legendTopY + 4 + idx * 13,
      text: line,
      size: 8.2,
      color: idx === 0 ? "#334155" : "#B45309",
    });
  });

  const height = legendTopY + 12 + legendLines.length * 14 + 14;
  elements.push({
    kind: "text",
    x: 20,
    y: height - 8,
    text: caption,
    size: 8,
    color: "#64748B",
  });

  return {
    width,
    height,
    title: step.diagram.title,
    caption,
    diagramType: "connection",
    elements: [buildHeaderElement(width, step.diagram.title), ...wireBackElements, ...elements, ...wireFrontElements],
    meta: {
      activeWireCount: current.length,
      dimmedWireCount: earlier.length,
      unverifiedParts: Array.from(unverifiedParts),
    },
  };
}

function buildInstructionFlowScene(step: GuideStep, kind: "connection" | "layout" | "flow", caption: string): DiagramScene {
  const width = 920;
  const items =
    step.instruction.length > 0
      ? step.instruction.slice(0, 4)
      : [step.title || "Follow step actions"];
  const boxW = Math.floor((width - 40 - (items.length - 1) * 24) / items.length);
  const boxH = 68;
  const y = 52;
  const elements: SceneElement[] = [buildHeaderElement(width, step.diagram.title || step.title)];

  items.forEach((txt, idx) => {
    const x = 20 + idx * (boxW + 24);
    elements.push({
      kind: "rect",
      x,
      y,
      w: boxW,
      h: boxH,
      rx: kind === "flow" ? 10 : 6,
      fill: "#EEF2FF",
      stroke: "#4F46E5",
      strokeWidth: 1.3,
    });
    elements.push({
      kind: "circle",
      cx: x + 16,
      cy: y + 16,
      r: 9,
      fill: "#4F46E5",
    });
    elements.push({
      kind: "text",
      x: x + 16,
      y: y + 19.5,
      text: String(idx + 1),
      size: 8.5,
      color: "#FFFFFF",
      weight: "bold",
      anchor: "middle",
    });
    const lines = wrapLabel(txt, Math.max(16, Math.floor((boxW - 22) / 5.4)));
    lines.forEach((line, lIdx) => {
      elements.push({
        kind: "text",
        x: x + 12,
        y: y + 36 + lIdx * 11.5,
        text: line,
        size: 8.2,
        color: "#1E293B",
      });
    });
    if (idx < items.length - 1) {
      elements.push({
        kind: "line",
        x1: x + boxW + 2,
        y1: y + boxH / 2,
        x2: x + boxW + 22,
        y2: y + boxH / 2,
        stroke: "#4F46E5",
        strokeWidth: 1.6,
      });
    }
  });

  const height = y + boxH + 34;
  elements.push({
    kind: "text",
    x: 20,
    y: height - 8,
    text: caption,
    size: 8,
    color: "#64748B",
  });

  return {
    width,
    height,
    title: step.diagram.title || step.title,
    caption,
    diagramType: kind,
    elements,
    meta: { activeWireCount: 0, dimmedWireCount: 0, unverifiedParts: [] },
  };
}

function buildLayoutOrFlowScene(step: GuideStep, kind: "layout" | "flow"): DiagramScene {
  const width = 920;
  const nodes = step.diagram.nodes ?? [];
  const edges = step.diagram.edges ?? [];
  const caption =
    kind === "flow"
      ? `Step ${step.n}: firmware and verification workflow. Follow each stage in order.`
      : `Step ${step.n}: physical layout diagram. Check clearances and cable routing before fixing parts.`;

  if (nodes.length === 0) {
    return buildInstructionFlowScene(step, kind, caption);
  }

  const elements: SceneElement[] = [buildHeaderElement(width, step.diagram.title)];
  const cols = Math.min(3, Math.max(1, nodes.length));
  const boxW = 220;
  const boxH = 60;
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
      rx: kind === "flow" ? 12 : 6,
      fill: "#F8FAFC",
      stroke: "#4F46E5",
      strokeWidth: 1.4,
    });
    const labelLines = wrapLabel(node.label, 28);
    labelLines.forEach((line, lIdx) => {
      elements.push({
        kind: "text",
        x: x + boxW / 2,
        y: y + 22 + lIdx * 12,
        text: line,
        size: 9.8,
        color: "#0F172A",
        weight: "bold",
        anchor: "middle",
      });
    });
    if (node.sublabel) {
      elements.push({
        kind: "text",
        x: x + boxW / 2,
        y: y + 46,
        text: node.sublabel,
        size: 8.2,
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
    x: 20,
    y: height - 8,
    text: caption,
    size: 8,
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
  const width = 920;
  const callouts =
    step.diagram.callouts && step.diagram.callouts.length > 0
      ? step.diagram.callouts
      : step.instruction.slice(0, 4).map((label, idx) => ({ n: idx + 1, label }));
  const caption = `Step ${step.n}: mechanical layout & placement check. Verify fit before tightening fasteners.`;

  const elements: SceneElement[] = [buildHeaderElement(width, step.diagram.title || step.title)];
  const rowH = 38;
  callouts.forEach((c, idx) => {
    const y = 50 + idx * rowH;
    elements.push({
      kind: "rect",
      x: 28,
      y,
      w: 180,
      h: 26,
      rx: 5,
      fill: "#EEF2FF",
      stroke: "#4F46E5",
      strokeWidth: 1.2,
    });
    elements.push({
      kind: "text",
      x: 118,
      y: y + 16.5,
      text: `Sub-step ${c.n}`,
      size: 8.8,
      color: "#3730A3",
      weight: "bold",
      anchor: "middle",
    });
    elements.push({
      kind: "line",
      x1: 208,
      y1: y + 13,
      x2: 262,
      y2: y + 13,
      stroke: "#6366F1",
      strokeWidth: 1.2,
      dash: [4, 3],
    });
    elements.push({ kind: "circle", cx: 276, cy: y + 13, r: 10, fill: "#4F46E5" });
    elements.push({
      kind: "text",
      x: 276,
      y: y + 16.5,
      text: String(c.n),
      size: 9,
      color: "#FFFFFF",
      weight: "bold",
      anchor: "middle",
    });
    const labelLines = wrapLabel(c.label, 84);
    elements.push({
      kind: "text",
      x: 296,
      y: y + 16,
      text: labelLines[0] ?? c.label,
      size: 9.2,
      color: "#0F172A",
      weight: "bold",
    });
  });

  const height = 50 + callouts.length * rowH + 34;
  elements.push({
    kind: "text",
    x: 20,
    y: height - 8,
    text: caption,
    size: 8,
    color: "#64748B",
  });

  return {
    width,
    height,
    title: step.diagram.title || step.title,
    caption,
    diagramType: "assembly",
    elements,
    meta: { activeWireCount: 0, dimmedWireCount: 0, unverifiedParts: [] },
  };
}

function buildSignalScene(step: GuideStep): DiagramScene {
  const width = 920;
  const signals = step.diagram.signals ?? [];
  const caption = `Step ${step.n}: signal waveform and timing reference.`;
  if (signals.length === 0) {
    return buildInstructionFlowScene(step, "flow", caption);
  }

  const elements: SceneElement[] = [buildHeaderElement(width, step.diagram.title)];
  const traceLeft = 190;
  const traceW = 680;
  const rowH = 44;

  signals.forEach((sig, idx) => {
    const baseY = 58 + idx * rowH;
    elements.push({
      kind: "text",
      x: 20,
      y: baseY + 14,
      text: sig.name,
      size: 9.5,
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

  const height = 58 + signals.length * rowH + 34;
  elements.push({
    kind: "text",
    x: 20,
    y: height - 8,
    text: caption,
    size: 8,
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

function buildHeaderElement(width: number, title: string): SceneElement {
  return {
    kind: "text",
    x: 20,
    y: 26,
    text: title.length > 88 ? `${title.slice(0, 85)}...` : title,
    size: 11.5,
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
