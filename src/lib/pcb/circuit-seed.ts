/**
 * Seeds a PCB Studio SchematicSheet from Circuit Simulator parts & wires.
 * Parts without a matching symbol are listed honestly, never silently dropped.
 */

import type { CanvasPart, CanvasWire } from "@/lib/workspace/sim/canvas/types";
import { getSymbolDef } from "./symbols";
import type { SchematicSheet, SchSymbol } from "./types";

const KIND_TO_SYMBOL: Record<string, string> = {
  resistor: "Resistor",
  capacitor: "Capacitor",
  led: "LED",
  diode: "Diode",
  button: "Switch_Push",
  battery: "Battery",
};

export interface CircuitSeedResult {
  sheet: SchematicSheet;
  mappedCount: number;
  unmappedParts: string[];
}

export function seedSchematicFromCircuit(
  parts: CanvasPart[],
  wires: CanvasWire[]
): CircuitSeedResult {
  void wires;
  const symbols: SchSymbol[] = [];
  const unmappedParts: string[] = [];
  let x = 20;
  let y = 20;
  const counts = new Map<string, number>();

  for (const part of parts) {
    if (part.kind === "breadboard") continue;
    const symKey = KIND_TO_SYMBOL[part.kind];
    const def = symKey ? getSymbolDef(symKey) : undefined;
    if (!def) {
      unmappedParts.push(`${part.props.label || part.kind} (${part.kind})`);
      continue;
    }
    const n = (counts.get(def.refPrefix) ?? 0) + 1;
    counts.set(def.refPrefix, n);
    symbols.push({
      id: `cs_${part.id}`,
      symbolKey: def.key,
      ref: `${def.refPrefix}${n}`,
      value: part.props.resistorOhms ? `${part.props.resistorOhms}Ω` : part.props.ledColor || def.defaultValue,
      footprint: def.defaultFootprint,
      x,
      y,
      rotation: 0,
    });
    x += 22;
    if (x > 90) {
      x = 20;
      y += 20;
    }
  }

  return {
    sheet: {
      symbols,
      wires: [],
      labels: [],
      powerPorts: [],
      noConnects: [],
    },
    mappedCount: symbols.length,
    unmappedParts,
  };
}
