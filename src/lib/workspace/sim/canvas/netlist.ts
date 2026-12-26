import { getBreadboardCols, getCatalogPartMeta, getPinWorldPosition } from "./parts-catalog";
import type {
  CanvasPart,
  CanvasWire,
  CircuitDesignCheck,
  NetInfo,
  NetlistResult,
} from "./types";

class UnionFind {
  private parent = new Map<string, string>();

  add(x: string) {
    if (!this.parent.has(x)) this.parent.set(x, x);
  }

  find(x: string): string {
    let p = this.parent.get(x);
    if (p === undefined) {
      this.parent.set(x, x);
      return x;
    }
    while (p !== this.parent.get(p)) {
      const gp = this.parent.get(p)!;
      this.parent.set(x, gp);
      x = gp;
      p = this.parent.get(x)!;
    }
    return p;
  }

  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }

  groups(): Map<string, string[]> {
    const out = new Map<string, string[]>();
    for (const k of this.parent.keys()) {
      const r = this.find(k);
      const arr = out.get(r) ?? [];
      arr.push(k);
      out.set(r, arr);
    }
    return out;
  }
}

export function pinKey(partId: string, pinId: string): string {
  return `${partId}:${pinId}`;
}

export function buildCircuitNetlist(
  parts: CanvasPart[],
  wires: CanvasWire[],
  snapTolerancePx = 9
): NetlistResult {
  const uf = new UnionFind();

  // Register every pin
  for (const part of parts) {
    const meta = getCatalogPartMeta(part.kind);
    for (const pin of meta.getPins(part.props)) {
      uf.add(pinKey(part.id, pin.id));
    }
  }

  // 1. Breadboard internal strips & power rails
  for (const part of parts) {
    if (part.kind !== "breadboard") continue;
    const cols = getBreadboardCols(part.props.breadboardSize ?? "half400");
    const split = Boolean(part.props.splitRails);

    // 5-hole vertical strips: a..e and f..j (centre gap NOT connected!)
    const upper = ["a", "b", "c", "d", "e"];
    const lower = ["f", "g", "h", "i", "j"];
    for (let c = 1; c <= cols; c++) {
      for (let r = 1; r < 5; r++) {
        uf.union(pinKey(part.id, `${upper[0]}${c}`), pinKey(part.id, `${upper[r]}${c}`));
        uf.union(pinKey(part.id, `${lower[0]}${c}`), pinKey(part.id, `${lower[r]}${c}`));
      }
    }

    // Power rails (continuous by default, split at midpoint if splitRails is true)
    const half = Math.floor(cols / 2);
    for (const prefix of ["tp_", "tn_", "bp_", "bn_"]) {
      for (let c = 1; c < cols; c++) {
        if (split && c === half) continue;
        uf.union(pinKey(part.id, `${prefix}${c - 1}`), pinKey(part.id, `${prefix}${c}`));
      }
    }
  }

  // 2. Snap non-breadboard part pins onto breadboard holes
  const breadboards = parts.filter((p) => p.kind === "breadboard");
  if (breadboards.length > 0) {
    const holePositions: Array<{ key: string; x: number; y: number }> = [];
    for (const bb of breadboards) {
      const meta = getCatalogPartMeta("breadboard");
      for (const pin of meta.getPins(bb.props)) {
        const pos = getPinWorldPosition(bb, pin.id);
        if (pos) holePositions.push({ key: pinKey(bb.id, pin.id), x: pos.x, y: pos.y });
      }
    }

    for (const part of parts) {
      if (part.kind === "breadboard" || part.kind === "uno" || part.kind === "nano") continue;
      const meta = getCatalogPartMeta(part.kind);
      for (const pin of meta.getPins(part.props)) {
        const pos = getPinWorldPosition(part, pin.id);
        if (!pos) continue;
        for (const hole of holePositions) {
          if (Math.hypot(pos.x - hole.x, pos.y - hole.y) <= snapTolerancePx) {
            uf.union(pinKey(part.id, pin.id), hole.key);
            break;
          }
        }
      }
    }
  }

  // 3. Explicit wires
  for (const w of wires) {
    uf.union(pinKey(w.from.partId, w.from.pinId), pinKey(w.to.partId, w.to.pinId));
  }

  // 4. Build NetInfo list
  const partById = new Map(parts.map((p) => [p.id, p]));
  const pinToNet = new Map<string, string>();
  const nets: NetInfo[] = [];
  let netCounter = 1;

  for (const [, rawMembers] of uf.groups().entries()) {
    // Only surface nets that have >1 connection (or belong to an MCU/component directly)
    const nonBbMembers = rawMembers.filter((m) => {
      const pid = m.split(":")[0]!;
      return partById.get(pid)?.kind !== "breadboard";
    });
    if (nonBbMembers.length === 0) continue;

    let is5v = false;
    let is3v3 = false;
    let isGnd = false;
    const mcuPins: string[] = [];

    const members = rawMembers.map((m) => {
      const [pId, pn] = m.split(":") as [string, string];
      const part = partById.get(pId);
      if (part?.kind === "uno" || part?.kind === "nano") {
        if (pn === "5V" || pn === "VIN") is5v = true;
        if (pn === "3V3") is3v3 = true;
        if (pn === "GND" || pn === "GND2") isGnd = true;
        mcuPins.push(pn);
      }
      if (part?.kind === "battery") {
        if (pn === "POS") is5v = true;
        if (pn === "NEG") isGnd = true;
      }
      return { partId: pId, pinId: pn };
    });

    const netId = `N${netCounter++}`;
    const label = is5v && isGnd
      ? `SHORT 5V-GND (${netId})`
      : is5v
        ? `5V (${netId})`
        : is3v3
          ? `3V3 (${netId})`
          : isGnd
            ? `GND (${netId})`
            : mcuPins.length > 0
              ? `${mcuPins[0]} (${netId})`
              : netId;

    for (const m of rawMembers) {
      pinToNet.set(m, netId);
    }

    nets.push({ id: netId, label, members, is5v, is3v3, isGnd, mcuPins });
  }

  // 5. Design Checks
  const checks: CircuitDesignCheck[] = [];
  const shorted5vGnd = nets.some((n) => n.is5v && n.isGnd);
  if (shorted5vGnd) {
    checks.push({
      id: "short-5v-gnd",
      severity: "fail",
      title: "Short circuit: 5V connected directly to GND",
      detail: "A wire or breadboard strip connects a 5V/VIN pin directly to GND. Remove the short immediately.",
    });
  } else {
    checks.push({
      id: "no-short",
      severity: "pass",
      title: "No 5V–GND short detected",
      detail: "Power and ground rails are properly separated.",
    });
  }

  // Check two different digital MCU pins shorted together
  for (const net of nets) {
    const digiPins = net.mcuPins.filter((p) => p.startsWith("D"));
    if (digiPins.length >= 2) {
      checks.push({
        id: `short-io-${net.id}`,
        severity: "warn",
        title: `Multiple MCU pins on same net (${digiPins.join(", ")})`,
        detail: "If both are configured as outputs, driving them differently can damage the pins.",
      });
    }
  }

  // Check floating LEDs
  for (const part of parts) {
    if (part.kind !== "led") continue;
    const nA = pinToNet.get(pinKey(part.id, "A"));
    const nK = pinToNet.get(pinKey(part.id, "K"));
    const netA = nets.find((n) => n.id === nA);
    const netK = nets.find((n) => n.id === nK);
    const aConnected = (netA?.members.length ?? 0) > 1;
    const kConnected = (netK?.members.length ?? 0) > 1;
    if (!aConnected || !kConnected) {
      checks.push({
        id: `float-led-${part.id}`,
        severity: "warn",
        title: "Floating LED pin",
        detail: "Connect both the Anode (+) and Cathode (−) of the LED to complete the circuit.",
        partId: part.id,
      });
    }
  }

  return { nets, pinToNet, shorted5vGnd, checks };
}
