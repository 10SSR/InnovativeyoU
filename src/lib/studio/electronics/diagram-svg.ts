import type { DesignSpec } from "../spec-schema";
import type { CheckedNetlist } from "./netlist";

function escXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Generates a crisp, deterministic 2D SVG wiring diagram directly from the checked netlist.
 * Works identically for inline preview, SVG download, and PNG canvas rasterization.
 */
export function buildWiringDiagramSvg(spec: DesignSpec, netlist: CheckedNetlist): string {
  const eParts = spec.parts.filter((p) => netlist.electronicPartIds.includes(p.id));
  const cols = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(Math.max(1, eParts.length)))));
  const rows = Math.max(1, Math.ceil(eParts.length / cols));
  const boxW = 190;
  const boxH = 74;
  const gapX = 90;
  const gapY = 76;
  const padX = 56;
  const padY = 82;
  const width = padX * 2 + cols * boxW + (cols - 1) * gapX;
  const height = padY + rows * boxH + (rows - 1) * gapY + 86;

  const posMap = new Map<string, { x: number; y: number; cx: number; cy: number }>();
  eParts.forEach((p, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = padX + col * (boxW + gapX);
    const y = padY + row * (boxH + gapY);
    posMap.set(p.id, { x, y, cx: x + boxW / 2, cy: y + boxH / 2 });
  });

  const wirePaths = netlist.wires
    .map((w, idx) => {
      const a = posMap.get(w.fromPartId);
      const b = posMap.get(w.toPartId);
      if (!a || !b) return "";
      const lane = ((idx % 5) - 2) * 8;
      const mx = (a.cx + b.cx) / 2;
      const my = (a.cy + b.cy) / 2 + lane;
      const stroke = w.signalType === "ground" ? "#94a3b8" : w.colorHex;
      const dash = w.signalType === "ground" ? 'stroke-dasharray="5 3"' : "";
      return `<path d="M ${a.cx} ${a.cy} Q ${mx} ${my} ${b.cx} ${b.cy}" fill="none" stroke="${stroke}" stroke-width="2.4" ${dash} opacity="0.92" />`;
    })
    .join("\n  ");

  const nodes = eParts
    .map((p) => {
      const pos = posMap.get(p.id)!;
      const title = escXml(p.label.slice(0, 22));
      const sub = escXml(`${p.role} · ${p.libraryKey}`);
      return `<g>
    <rect x="${pos.x}" y="${pos.y}" width="${boxW}" height="${boxH}" rx="12" fill="#0f172a" stroke="#e5a928" stroke-width="1.5" />
    <text x="${pos.x + 12}" y="${pos.y + 30}" fill="#f8fafc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600">${title}</text>
    <text x="${pos.x + 12}" y="${pos.y + 50}" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="10">${sub}</text>
  </g>`;
    })
    .join("\n  ");

  const legendY = height - 34;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <rect width="100%" height="100%" fill="#020617" />
  <text x="${padX}" y="38" fill="#f8fafc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18" font-weight="700">${escXml(spec.title)} — Wiring Diagram</text>
  <text x="${padX}" y="58" fill="#94a3b8" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">${eParts.length} electronic parts · ${netlist.wires.length} checked connections · Original concept. Not affiliated with any brand.</text>
  ${wirePaths}
  ${nodes}
  <g transform="translate(${padX}, ${legendY})" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" fill="#cbd5e1">
    <line x1="0" y1="0" x2="22" y2="0" stroke="#ef4444" stroke-width="3" /><text x="28" y="4">Power</text>
    <line x1="88" y1="0" x2="110" y2="0" stroke="#94a3b8" stroke-width="3" stroke-dasharray="5 3" /><text x="116" y="4">Ground</text>
    <line x1="184" y1="0" x2="206" y2="0" stroke="#f59e0b" stroke-width="3" /><text x="212" y="4">PWM</text>
    <line x1="264" y1="0" x2="286" y2="0" stroke="#38bdf8" stroke-width="3" /><text x="292" y="4">Digital</text>
    <line x1="354" y1="0" x2="376" y2="0" stroke="#fb923c" stroke-width="3" /><text x="382" y="4">Motor</text>
    <line x1="440" y1="0" x2="462" y2="0" stroke="#a855f7" stroke-width="3" /><text x="468" y="4">I2C</text>
    <line x1="510" y1="0" x2="532" y2="0" stroke="#22c55e" stroke-width="3" /><text x="538" y="4">UART</text>
  </g>
</svg>`;
}
