import type { DesignSpec, SpecPart } from "../spec-schema";
import type { CheckedNetlist, NetlistWire } from "./netlist";
import { getPartElectricalProfile } from "./terminals";

function escXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getDesignatorPrefix(category: string): string {
  switch (category) {
    case "power":
      return "BT";
    case "switch":
      return "SW";
    case "regulator":
    case "controller":
    case "driver":
    case "esc":
    case "receiver":
      return "U";
    case "motor_dc":
    case "motor_brushless":
    case "servo":
      return "M";
    default:
      return "J";
  }
}

function getCategoryAccent(category: string): string {
  switch (category) {
    case "power":
    case "regulator":
    case "switch":
      return "#ef4444";
    case "controller":
      return "#e5a928";
    case "driver":
    case "esc":
      return "#f97316";
    case "motor_dc":
    case "motor_brushless":
    case "servo":
      return "#38bdf8";
    default:
      return "#a855f7";
  }
}

function getColumnForCategory(category: string): 0 | 1 | 2 {
  if (category === "power" || category === "switch" || category === "regulator") return 0;
  if (category === "controller" || category === "driver" || category === "esc" || category === "receiver") return 1;
  return 2;
}

interface NodeLayout {
  part: SpecPart;
  designator: string;
  category: string;
  accent: string;
  unusedPins: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hasGround: boolean;
  powerTags: Array<{ label: string; pin: string; color: string }>;
  col: 0 | 1 | 2;
}

function roundedOrthoPath(pts: Array<[number, number]>, r = 8): string {
  if (pts.length < 2) return "";
  if (pts.length === 2) return `M ${pts[0]![0]} ${pts[0]![1]} L ${pts[1]![0]} ${pts[1]![1]}`;
  let d = `M ${pts[0]![0]} ${pts[0]![1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1]!;
    const cur = pts[i]!;
    const next = pts[i + 1]!;
    const d1 = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    const d2 = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
    const rad = Math.min(r, d1 / 2, d2 / 2);
    if (rad < 1) {
      d += ` L ${cur[0]} ${cur[1]}`;
      continue;
    }
    const ax = cur[0] - ((cur[0] - prev[0]) / d1) * rad;
    const ay = cur[1] - ((cur[1] - prev[1]) / d1) * rad;
    const bx = cur[0] + ((next[0] - cur[0]) / d2) * rad;
    const by = cur[1] + ((next[1] - cur[1]) / d2) * rad;
    d += ` L ${ax} ${ay} Q ${cur[0]} ${cur[1]} ${bx} ${by}`;
  }
  const last = pts[pts.length - 1]!;
  d += ` L ${last[0]} ${last[1]}`;
  return d;
}

/**
 * Generates a Blinkproof-grade dot-grid left-to-right node wiring schematic SVG
 * with power rail pills, local 3-bar ground symbols, designator badges, unused-pin counts,
 * and orthogonal rounded-corner signal wires with inline net-name pills.
 */
export function buildWiringDiagramSvg(spec: DesignSpec, netlist: CheckedNetlist): string {
  const eParts = spec.parts.filter((p) => netlist.electronicPartIds.includes(p.id));
  const usedPinsByPart = new Map<string, Set<string>>();
  for (const w of netlist.wires) {
    if (!usedPinsByPart.has(w.fromPartId)) usedPinsByPart.set(w.fromPartId, new Set());
    if (!usedPinsByPart.has(w.toPartId)) usedPinsByPart.set(w.toPartId, new Set());
    usedPinsByPart.get(w.fromPartId)!.add(w.fromTerminal);
    usedPinsByPart.get(w.toPartId)!.add(w.toTerminal);
  }

  // Assign clean engineering designators (BT1, U1, U2, M1, J1...)
  const counters = new Map<string, number>();
  const colBuckets: [SpecPart[], SpecPart[], SpecPart[]] = [[], [], []];
  const metaByPart = new Map<
    string,
    { designator: string; category: string; accent: string; unusedPins: number; col: 0 | 1 | 2 }
  >();

  for (const p of eParts) {
    const profile = getPartElectricalProfile(p.libraryKey, p.label, p.role);
    const prefix = getDesignatorPrefix(profile.category);
    const n = (counters.get(prefix) ?? 0) + 1;
    counters.set(prefix, n);
    const col = getColumnForCategory(profile.category);
    colBuckets[col].push(p);
    const usedCount = usedPinsByPart.get(p.id)?.size ?? 0;
    metaByPart.set(p.id, {
      designator: `${prefix}${n}`,
      category: profile.category,
      accent: getCategoryAccent(profile.category),
      unusedPins: Math.max(0, profile.terminals.length - usedCount),
      col,
    });
  }

  // Only draw non-empty columns compactly left-to-right
  const activeCols = colBuckets.filter((b) => b.length > 0);
  const colCount = Math.max(1, activeCols.length);
  const cardW = 216;
  const cardH = 88;
  const gapX = 128;
  const gapY = 66;
  const padX = 56;
  const padTop = 98;
  const padBottom = 86;

  const maxRows = Math.max(1, ...activeCols.map((c) => c.length));
  const width = Math.max(760, padX * 2 + colCount * cardW + (colCount - 1) * gapX);
  const height = Math.max(380, padTop + maxRows * cardH + (maxRows - 1) * gapY + padBottom);

  const layoutMap = new Map<string, NodeLayout>();
  const groundParts = new Set<string>();
  const powerTagMap = new Map<string, Array<{ label: string; pin: string; color: string }>>();

  // Separate global ground & multi-fanout power rails into clean pills/symbols
  const signalWires: NetlistWire[] = [];
  for (const w of netlist.wires) {
    if (w.signalType === "ground") {
      groundParts.add(w.fromPartId);
      groundParts.add(w.toPartId);
      continue;
    }
    if (w.signalType === "power") {
      const vLabel = w.voltageV > 0 ? `${w.voltageV} V` : "PWR";
      const railColor = w.voltageV >= 11 ? "#f97316" : w.voltageV >= 6 ? "#ef4444" : "#f59e0b";
      for (const [pid, pin] of [
        [w.fromPartId, w.fromTerminal],
        [w.toPartId, w.toTerminal],
      ] as const) {
        if (!powerTagMap.has(pid)) powerTagMap.set(pid, []);
        const arr = powerTagMap.get(pid)!;
        if (!arr.some((t) => t.label === vLabel) && arr.length < 3) {
          arr.push({ label: vLabel, pin, color: railColor });
        }
      }
      continue;
    }
    signalWires.push(w);
  }

  // Position nodes vertically centered per column
  const innerH = height - padTop - padBottom;
  activeCols.forEach((bucket, cIdx) => {
    const colH = bucket.length * cardH + (bucket.length - 1) * gapY;
    const startY = padTop + (innerH - colH) / 2;
    const x = padX + cIdx * (cardW + gapX);
    bucket.forEach((p, rIdx) => {
      const m = metaByPart.get(p.id)!;
      layoutMap.set(p.id, {
        part: p,
        designator: m.designator,
        category: m.category,
        accent: m.accent,
        unusedPins: m.unusedPins,
        x,
        y: startY + rIdx * (cardH + gapY),
        w: cardW,
        h: cardH,
        hasGround: groundParts.has(p.id),
        powerTags: powerTagMap.get(p.id) ?? [],
        col: m.col,
      });
    });
  });

  // Track port offsets per node side so wires never stack on the same pixel!
  const portUsed = new Map<string, number>();
  const allocPortY = (node: NodeLayout, side: "left" | "right"): number => {
    const key = `${node.part.id}:${side}`;
    const idx = portUsed.get(key) ?? 0;
    portUsed.set(key, idx + 1);
    return node.y + 30 + ((idx % 4) * 14);
  };

  // Column header labels
  const colTitles = activeCols.map((bucket) => {
    const first = metaByPart.get(bucket[0]!.id)!;
    if (first.col === 0) return "POWER & PROTECTION";
    if (first.col === 1) return "CONTROLLER & DRIVER";
    return "SENSORS & ACTUATORS";
  });

  const colHeadersSvg = activeCols
    .map((_, cIdx) => {
      const x = padX + cIdx * (cardW + gapX);
      return `<text x="${x}" y="${padTop - 26}" fill="#64748b" font-family="ui-monospace, monospace" font-size="9.5" font-weight="600" letter-spacing="0.08em">${colTitles[cIdx]}</text>`;
    })
    .join("\n  ");

  // Orthogonal rounded signal wire routing + circular pin dots + inline net pills
  const wireSvgParts: string[] = [];
  signalWires.forEach((w, idx) => {
    const a = layoutMap.get(w.fromPartId);
    const b = layoutMap.get(w.toPartId);
    if (!a || !b) return;

    const sameCol = a.x === b.x;
    const goRight = b.x >= a.x;
    const x1 = sameCol ? a.x + a.w : goRight ? a.x + a.w : a.x;
    const x2 = sameCol ? b.x + b.w : goRight ? b.x : b.x + b.w;
    const y1 = allocPortY(a, sameCol ? "right" : goRight ? "right" : "left");
    const y2 = allocPortY(b, sameCol ? "right" : goRight ? "left" : "right");

    const laneSpread = 24;
    const laneIdx = (idx % 6) - 2.5;
    const trackX = sameCol
      ? x1 + 32 + (idx % 5) * 18
      : (x1 + x2) / 2 + laneIdx * laneSpread;

    const pts: Array<[number, number]> = [
      [x1, y1],
      [trackX, y1],
      [trackX, y2],
      [x2, y2],
    ];
    const d = roundedOrthoPath(pts, 7);
    const color = w.colorHex;
    const pillText = escXml(w.fromTerminal || w.signalType.toUpperCase());
    const pillW = Math.max(28, pillText.length * 6.2 + 12);
    const pillX = trackX - pillW / 2;
    const tFrac = 0.25 + (idx % 4) * 0.17;
    const pillY = y1 + (y2 - y1) * tFrac - 7.5;

    wireSvgParts.push(`<g data-wire-id="${escXml(w.id)}">
      <path d="${d}" fill="none" stroke="${color}" stroke-width="2.1" stroke-opacity="0.9" />
      <circle cx="${x1}" cy="${y1}" r="3.4" fill="${color}" stroke="#0c0f15" stroke-width="1.2" />
      <circle cx="${x2}" cy="${y2}" r="3.4" fill="${color}" stroke="#0c0f15" stroke-width="1.2" />
      <rect x="${pillX}" y="${pillY}" width="${pillW}" height="15" rx="7.5" fill="#131720" stroke="${color}" stroke-width="0.9" stroke-opacity="0.7" />
      <text x="${trackX}" y="${pillY + 10.5}" fill="#e2e8f0" font-family="ui-monospace, monospace" font-size="8.2" font-weight="600" text-anchor="middle">${pillText}</text>
    </g>`);
  });

  // Render sleek node cards with designator badge, power pills, earth symbol & unused-pin readout
  const nodeSvgParts: string[] = [];
  for (const n of layoutMap.values()) {
    const rawLabel = n.part.label.length > 26 ? `${n.part.label.slice(0, 25)}…` : n.part.label;
    const title = escXml(rawLabel);
    const subParts = [n.category.replace(/_/g, " ")];
    if (n.unusedPins > 0) subParts.push(`${n.unusedPins} pin${n.unusedPins === 1 ? "" : "s"} unused`);
    const sub = escXml(subParts.join(" · "));

    const powerPills = n.powerTags
      .map((tag, ti) => {
        const px = n.x + ti * 60;
        const py = n.y - 20;
        const tw = Math.max(42, tag.label.length * 6.5 + 14);
        return `<g>
          <line x1="${px + tw / 2}" y1="${py + 14}" x2="${px + tw / 2}" y2="${n.y}" stroke="${tag.color}" stroke-width="1.5" />
          <rect x="${px}" y="${py}" width="${tw}" height="14" rx="7" fill="${tag.color}" fill-opacity="0.18" stroke="${tag.color}" stroke-width="1" />
          <text x="${px + tw / 2}" y="${py + 9.8}" fill="#f8fafc" font-family="ui-monospace, monospace" font-size="8.2" font-weight="700" text-anchor="middle">${escXml(tag.label)}</text>
        </g>`;
      })
      .join("");

    const gx = n.x + n.w / 2;
    const gy = n.y + n.h;
    const gndSvg = n.hasGround
      ? `<g stroke="#64748b" stroke-width="1.6" stroke-linecap="round">
          <line x1="${gx}" y1="${gy}" x2="${gx}" y2="${gy + 11}" />
          <line x1="${gx - 10}" y1="${gy + 11}" x2="${gx + 10}" y2="${gy + 11}" />
          <line x1="${gx - 6.5}" y1="${gy + 15}" x2="${gx + 6.5}" y2="${gy + 15}" />
          <line x1="${gx - 3}" y1="${gy + 19}" x2="${gx + 3}" y2="${gy + 19}" />
        </g>`
      : "";

    nodeSvgParts.push(`<g data-node-id="${escXml(n.part.id)}">
      ${powerPills}
      <rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="12" fill="#131720" stroke="#2a3242" stroke-width="1.3" />
      <rect x="${n.x}" y="${n.y}" width="${n.w}" height="4" rx="2" fill="${n.accent}" fill-opacity="0.9" />
      <rect x="${n.x + 12}" y="${n.y + 16}" width="${Math.max(26, n.designator.length * 7 + 12)}" height="18" rx="6" fill="${n.accent}" fill-opacity="0.18" stroke="${n.accent}" stroke-width="0.9" />
      <text x="${n.x + 12 + Math.max(26, n.designator.length * 7 + 12) / 2}" y="${n.y + 28.5}" fill="#f8fafc" font-family="ui-monospace, monospace" font-size="9.5" font-weight="700" text-anchor="middle">${escXml(n.designator)}</text>
      <text x="${n.x + 14}" y="${n.y + 52}" fill="#f8fafc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12.5" font-weight="600">${title}</text>
      <text x="${n.x + 14}" y="${n.y + 70}" fill="#8b95a8" font-family="ui-monospace, monospace" font-size="9.5">${sub}</text>
      ${gndSvg}
    </g>`);
  }

  const legendY = height - 30;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <pattern id="bp-dots" width="22" height="22" patternUnits="userSpaceOnUse">
      <circle cx="1.5" cy="1.5" r="1.1" fill="#232a38" />
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="#0c0f15" />
  <rect width="100%" height="100%" fill="url(#bp-dots)" />
  <text x="${padX}" y="36" fill="#f8fafc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="17" font-weight="700">${escXml(spec.title)} — Node Wiring Schematic</text>
  <text x="${padX}" y="54" fill="#8b95a8" font-family="ui-monospace, monospace" font-size="10.5">${eParts.length} modules · ${netlist.wires.length} checked nets · Power pills &amp; local earth symbols simplify rails</text>
  ${colHeadersSvg}
  ${wireSvgParts.join("\n  ")}
  ${nodeSvgParts.join("\n  ")}
  <g transform="translate(${padX}, ${legendY})" font-family="ui-sans-serif, system-ui, sans-serif" font-size="10.5" fill="#cbd5e1">
    <rect x="0" y="-7" width="16" height="12" rx="6" fill="#ef4444" fill-opacity="0.25" stroke="#ef4444" /><text x="22" y="3">Power rail</text>
    <line x1="94" y1="0" x2="112" y2="0" stroke="#64748b" stroke-width="2" /><text x="118" y="3">Ground (earth)</text>
    <line x1="214" y1="0" x2="234" y2="0" stroke="#f59e0b" stroke-width="2.5" /><text x="240" y="3">PWM</text>
    <line x1="286" y1="0" x2="306" y2="0" stroke="#38bdf8" stroke-width="2.5" /><text x="312" y="3">Digital</text>
    <line x1="366" y1="0" x2="386" y2="0" stroke="#fb923c" stroke-width="2.5" /><text x="392" y="3">Motor</text>
    <line x1="442" y1="0" x2="462" y2="0" stroke="#a855f7" stroke-width="2.5" /><text x="468" y="3">I2C</text>
    <line x1="504" y1="0" x2="524" y2="0" stroke="#22c55e" stroke-width="2.5" /><text x="530" y="3">UART</text>
    <line x1="576" y1="0" x2="596" y2="0" stroke="#2dd4bf" stroke-width="2.5" /><text x="602" y="3">Analog</text>
  </g>
</svg>`;
}
