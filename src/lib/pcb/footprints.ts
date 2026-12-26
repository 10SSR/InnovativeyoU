/**
 * Curated maker footprint library for PCB Studio.
 * All dimensions are original parametric definitions from standard public IPC/JEDEC/Arduino geometry.
 * Every entry explicitly carries source, verified: false, and licence: "MIT".
 */

import type { FootprintDef, FootprintPad, PcbFootprint, PcbLayerId } from "./types";

const BASE_META = {
  source: "InnovativeyoU Curated Library (original parametric dimensions)",
  verified: false,
  licence: "MIT",
};

const SMD_F: PcbLayerId[] = ["F.Cu", "F.Mask", "F.Paste"];
const THT_ALL: PcbLayerId[] = ["F.Cu", "B.Cu", "F.Mask", "B.Mask"];

function twoPadSmd(
  key: string,
  name: string,
  category: string,
  desc: string,
  pitch: number,
  pw: number,
  ph: number,
  cw: number,
  ch: number,
  height: number
): FootprintDef {
  return {
    key,
    name,
    category,
    description: desc,
    ...BASE_META,
    pads: [
      { number: "1", type: "smd", shape: "roundrect", x: -pitch / 2, y: 0, w: pw, h: ph, layers: SMD_F, roundRectRatio: 0.2 },
      { number: "2", type: "smd", shape: "roundrect", x: pitch / 2, y: 0, w: pw, h: ph, layers: SMD_F, roundRectRatio: 0.2 },
    ],
    courtyard: { minX: -cw / 2, minY: -ch / 2, maxX: cw / 2, maxY: ch / 2 },
    silkLines: [
      { x1: -cw / 2, y1: -ch / 2, x2: cw / 2, y2: -ch / 2 },
      { x1: -cw / 2, y1: ch / 2, x2: cw / 2, y2: ch / 2 },
    ],
    bodyHeightMm: height,
    bodyBox: { w: pitch + pw * 0.4, h: ph * 0.85, shape: "box" },
  };
}

function pinHeader(cols: number, rows: number, pitch = 2.54): FootprintDef {
  const key = `PinHeader_${cols}x${rows}_P2.54mm`;
  const pads: FootprintPad[] = [];
  let num = 1;
  const xSpan = (rows - 1) * pitch;
  const ySpan = (cols - 1) * pitch;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      pads.push({
        number: String(num++),
        type: "thru_hole",
        shape: num === 2 ? "rect" : "circle",
        x: r * pitch - xSpan / 2,
        y: c * pitch - ySpan / 2,
        w: 1.7,
        h: 1.7,
        drill: 1.0,
        layers: THT_ALL,
      });
    }
  }
  const hx = xSpan / 2 + 1.4;
  const hy = ySpan / 2 + 1.4;
  return {
    key,
    name: `Pin Header ${cols}x${rows} (2.54 mm)`,
    category: "Connectors",
    description: `${cols * rows}-pin 2.54 mm pitch through-hole header`,
    ...BASE_META,
    pads,
    courtyard: { minX: -hx, minY: -hy, maxX: hx, maxY: hy },
    silkLines: [
      { x1: -hx + 0.1, y1: -hy + 0.1, x2: hx - 0.1, y2: -hy + 0.1 },
      { x1: hx - 0.1, y1: -hy + 0.1, x2: hx - 0.1, y2: hy - 0.1 },
      { x1: hx - 0.1, y1: hy - 0.1, x2: -hx + 0.1, y2: hy - 0.1 },
      { x1: -hx + 0.1, y1: hy - 0.1, x2: -hx + 0.1, y2: -hy + 0.1 },
    ],
    bodyHeightMm: 8.5,
    bodyBox: { w: hx * 1.8, h: hy * 1.8, shape: "box" },
  };
}

function dipPackage(pins: number, rowSpacing = 7.62): FootprintDef {
  const half = pins / 2;
  const pitch = 2.54;
  const ySpan = (half - 1) * pitch;
  const pads: FootprintPad[] = [];
  for (let i = 0; i < half; i++) {
    pads.push({
      number: String(i + 1),
      type: "thru_hole",
      shape: i === 0 ? "rect" : "oval",
      x: -rowSpacing / 2,
      y: -ySpan / 2 + i * pitch,
      w: 1.6,
      h: 1.6,
      drill: 0.8,
      layers: THT_ALL,
    });
    pads.push({
      number: String(pins - i),
      type: "thru_hole",
      shape: "oval",
      x: rowSpacing / 2,
      y: -ySpan / 2 + i * pitch,
      w: 1.6,
      h: 1.6,
      drill: 0.8,
      layers: THT_ALL,
    });
  }
  const hx = rowSpacing / 2 + 1.4;
  const hy = ySpan / 2 + 1.6;
  return {
    key: `DIP-${pins}_W7.62mm`,
    name: `DIP-${pins} (7.62 mm)`,
    category: "IC Packages",
    description: `${pins}-pin dual in-line package`,
    ...BASE_META,
    pads,
    courtyard: { minX: -hx, minY: -hy, maxX: hx, maxY: hy },
    silkLines: [
      { x1: -hx + 1.0, y1: -hy + 0.2, x2: hx - 1.0, y2: -hy + 0.2 },
      { x1: -hx + 1.0, y1: hy - 0.2, x2: hx - 1.0, y2: hy - 0.2 },
      { x1: -hx + 1.0, y1: -hy + 0.2, x2: -hx + 1.0, y2: hy - 0.2 },
      { x1: hx - 1.0, y1: -hy + 0.2, x2: hx - 1.0, y2: hy - 0.2 },
    ],
    bodyHeightMm: 4.5,
    bodyBox: { w: rowSpacing - 1, h: ySpan + 2.4, shape: "box" },
  };
}

function soicPackage(pins: number): FootprintDef {
  const half = pins / 2;
  const pitch = 1.27;
  const ySpan = (half - 1) * pitch;
  const pads: FootprintPad[] = [];
  for (let i = 0; i < half; i++) {
    pads.push({
      number: String(i + 1),
      type: "smd",
      shape: "roundrect",
      x: -2.7,
      y: -ySpan / 2 + i * pitch,
      w: 1.5,
      h: 0.6,
      layers: SMD_F,
    });
    pads.push({
      number: String(pins - i),
      type: "smd",
      shape: "roundrect",
      x: 2.7,
      y: -ySpan / 2 + i * pitch,
      w: 1.5,
      h: 0.6,
      layers: SMD_F,
    });
  }
  const hy = ySpan / 2 + 1.0;
  return {
    key: `SOIC-${pins}_3.9x`,
    name: `SOIC-${pins}`,
    category: "IC Packages",
    description: `${pins}-pin SOIC SMD package (1.27 mm pitch)`,
    ...BASE_META,
    pads,
    courtyard: { minX: -3.7, minY: -hy, maxX: 3.7, maxY: hy },
    silkLines: [
      { x1: -1.9, y1: -hy + 0.2, x2: 1.9, y2: -hy + 0.2 },
      { x1: -1.9, y1: hy - 0.2, x2: 1.9, y2: hy - 0.2 },
    ],
    bodyHeightMm: 1.6,
    bodyBox: { w: 3.9, h: ySpan + 1.2, shape: "box" },
  };
}

function mountingHole(diaLabel: string, drillMm: number): FootprintDef {
  const outer = drillMm + 2.4;
  return {
    key: `MountingHole_${diaLabel}`,
    name: `Mounting Hole ${diaLabel} (${drillMm} mm)`,
    category: "Mechanical",
    description: `Non-plated mounting hole for ${diaLabel} screw`,
    ...BASE_META,
    pads: [
      { number: "1", type: "np_thru_hole", shape: "circle", x: 0, y: 0, w: drillMm, h: drillMm, drill: drillMm, layers: [] },
    ],
    courtyard: { minX: -outer / 2, minY: -outer / 2, maxX: outer / 2, maxY: outer / 2 },
    silkLines: [],
    silkCircles: [{ cx: 0, cy: 0, r: outer / 2 - 0.2 }],
    bodyHeightMm: 0.1,
  };
}

function screwTerminal(pins: number, pitch = 5.08): FootprintDef {
  const span = (pins - 1) * pitch;
  const pads: FootprintPad[] = Array.from({ length: pins }, (_, i) => ({
    number: String(i + 1),
    type: "thru_hole",
    shape: i === 0 ? "rect" : "circle",
    x: -span / 2 + i * pitch,
    y: 0,
    w: 2.6,
    h: 2.6,
    drill: 1.3,
    layers: THT_ALL,
  }));
  const hx = span / 2 + 2.6;
  return {
    key: `ScrewTerminal_${pins}x${pitch}mm`,
    name: `Screw Terminal ${pins}-pin (${pitch} mm)`,
    category: "Connectors",
    description: `${pins}-pin PCB screw terminal block`,
    ...BASE_META,
    pads,
    courtyard: { minX: -hx, minY: -4.2, maxX: hx, maxY: 4.2 },
    silkLines: [
      { x1: -hx + 0.1, y1: -4.0, x2: hx - 0.1, y2: -4.0 },
      { x1: hx - 0.1, y1: -4.0, x2: hx - 0.1, y2: 4.0 },
      { x1: hx - 0.1, y1: 4.0, x2: -hx + 0.1, y2: 4.0 },
      { x1: -hx + 0.1, y1: 4.0, x2: -hx + 0.1, y2: -4.0 },
    ],
    bodyHeightMm: 10.0,
    bodyBox: { w: hx * 1.9, h: 7.5, shape: "box" },
  };
}

function jstXh(pins: number): FootprintDef {
  const pitch = 2.5;
  const span = (pins - 1) * pitch;
  const pads: FootprintPad[] = Array.from({ length: pins }, (_, i) => ({
    number: String(i + 1),
    type: "thru_hole",
    shape: i === 0 ? "rect" : "circle",
    x: -span / 2 + i * pitch,
    y: 0,
    w: 1.7,
    h: 1.9,
    drill: 0.9,
    layers: THT_ALL,
  }));
  const hx = span / 2 + 2.5;
  return {
    key: `JST_XH_${pins}pin_P2.5mm`,
    name: `JST-XH ${pins}-pin (2.5 mm)`,
    category: "Connectors",
    description: `${pins}-pin vertical JST-XH connector`,
    ...BASE_META,
    pads,
    courtyard: { minX: -hx, minY: -2.8, maxX: hx, maxY: 3.8 },
    silkLines: [
      { x1: -hx + 0.2, y1: -2.5, x2: hx - 0.2, y2: -2.5 },
      { x1: hx - 0.2, y1: -2.5, x2: hx - 0.2, y2: 3.5 },
      { x1: hx - 0.2, y1: 3.5, x2: -hx + 0.2, y2: 3.5 },
      { x1: -hx + 0.2, y1: 3.5, x2: -hx + 0.2, y2: -2.5 },
    ],
    bodyHeightMm: 7.0,
    bodyBox: { w: hx * 1.85, h: 5.8, shape: "box" },
  };
}

export const FOOTPRINT_LIBRARY: FootprintDef[] = [
  // SMD Resistors / Capacitors / LEDs
  twoPadSmd("R_0402", "Resistor 0402", "SMD Passive", "0402 metric 1005 SMD resistor", 1.0, 0.55, 0.62, 1.8, 1.0, 0.35),
  twoPadSmd("R_0603", "Resistor 0603", "SMD Passive", "0603 metric 1608 SMD resistor", 1.65, 0.8, 0.95, 2.9, 1.45, 0.45),
  twoPadSmd("R_0805", "Resistor 0805", "SMD Passive", "0805 metric 2012 SMD resistor", 1.9, 0.95, 1.35, 3.4, 1.9, 0.6),
  twoPadSmd("R_1206", "Resistor 1206", "SMD Passive", "1206 metric 3216 SMD resistor", 2.95, 1.15, 1.8, 4.7, 2.3, 0.65),
  twoPadSmd("C_0603", "Capacitor 0603", "SMD Passive", "0603 ceramic capacitor", 1.65, 0.8, 0.95, 2.9, 1.45, 0.8),
  twoPadSmd("C_0805", "Capacitor 0805", "SMD Passive", "0805 ceramic capacitor", 1.9, 0.95, 1.35, 3.4, 1.9, 1.0),
  twoPadSmd("C_1206", "Capacitor 1206", "SMD Passive", "1206 ceramic capacitor", 2.95, 1.15, 1.8, 4.7, 2.3, 1.2),
  twoPadSmd("LED_0603", "LED 0603", "SMD LED", "0603 SMD LED", 1.6, 0.8, 0.85, 2.9, 1.4, 0.6),
  twoPadSmd("LED_0805", "LED 0805", "SMD LED", "0805 SMD LED", 2.0, 1.0, 1.3, 3.5, 1.85, 0.8),
  twoPadSmd("LED_1206", "LED 1206", "SMD LED", "1206 SMD LED", 2.9, 1.1, 1.6, 4.6, 2.2, 1.1),
  // THT Passive
  {
    key: "R_Axial_DIN0207_P7.62mm",
    name: "Resistor Axial (7.62 mm)",
    category: "THT Passive",
    description: "Standard 1/4W through-hole axial resistor",
    ...BASE_META,
    pads: [
      { number: "1", type: "thru_hole", shape: "circle", x: -3.81, y: 0, w: 1.6, h: 1.6, drill: 0.8, layers: THT_ALL },
      { number: "2", type: "thru_hole", shape: "circle", x: 3.81, y: 0, w: 1.6, h: 1.6, drill: 0.8, layers: THT_ALL },
    ],
    courtyard: { minX: -4.9, minY: -1.5, maxX: 4.9, maxY: 1.5 },
    silkLines: [
      { x1: -2.6, y1: -1.2, x2: 2.6, y2: -1.2 },
      { x1: -2.6, y1: 1.2, x2: 2.6, y2: 1.2 },
      { x1: -2.6, y1: -1.2, x2: -2.6, y2: 1.2 },
      { x1: 2.6, y1: -1.2, x2: 2.6, y2: 1.2 },
    ],
    bodyHeightMm: 2.5,
    bodyBox: { w: 6.3, h: 2.5, shape: "cylinder" },
  },
  {
    key: "CP_Radial_D5.0mm_P2.0mm",
    name: "Electrolytic Cap Radial 5 mm",
    category: "THT Passive",
    description: "Radial electrolytic capacitor D5 mm, 2 mm pitch",
    ...BASE_META,
    pads: [
      { number: "1", type: "thru_hole", shape: "rect", x: -1.0, y: 0, w: 1.6, h: 1.6, drill: 0.8, layers: THT_ALL },
      { number: "2", type: "thru_hole", shape: "circle", x: 1.0, y: 0, w: 1.6, h: 1.6, drill: 0.8, layers: THT_ALL },
    ],
    courtyard: { minX: -2.9, minY: -2.9, maxX: 2.9, maxY: 2.9 },
    silkLines: [],
    silkCircles: [{ cx: 0, cy: 0, r: 2.6 }],
    bodyHeightMm: 7.0,
    bodyBox: { w: 5.0, h: 5.0, shape: "cylinder" },
  },
  {
    key: "LED_D5.0mm",
    name: "LED 5 mm THT",
    category: "THT LED",
    description: "Standard 5 mm radial through-hole LED (1=A, 2=K)",
    ...BASE_META,
    pads: [
      { number: "1", type: "thru_hole", shape: "circle", x: -1.27, y: 0, w: 1.7, h: 1.7, drill: 0.9, layers: THT_ALL },
      { number: "2", type: "thru_hole", shape: "rect", x: 1.27, y: 0, w: 1.7, h: 1.7, drill: 0.9, layers: THT_ALL },
    ],
    courtyard: { minX: -3.2, minY: -3.2, maxX: 3.2, maxY: 3.2 },
    silkLines: [],
    silkCircles: [{ cx: 0, cy: 0, r: 2.6 }],
    bodyHeightMm: 8.6,
    bodyBox: { w: 5.0, h: 5.0, shape: "cylinder" },
  },
  // Semiconductors & ICs
  {
    key: "SOT-23",
    name: "SOT-23",
    category: "IC Packages",
    description: "3-pin SOT-23 SMD transistor/diode package",
    ...BASE_META,
    pads: [
      { number: "1", type: "smd", shape: "roundrect", x: -0.95, y: 1.0, w: 0.65, h: 0.85, layers: SMD_F },
      { number: "2", type: "smd", shape: "roundrect", x: 0.95, y: 1.0, w: 0.65, h: 0.85, layers: SMD_F },
      { number: "3", type: "smd", shape: "roundrect", x: 0, y: -1.0, w: 0.65, h: 0.85, layers: SMD_F },
    ],
    courtyard: { minX: -1.8, minY: -1.7, maxX: 1.8, maxY: 1.7 },
    silkLines: [
      { x1: -1.45, y1: -0.5, x2: 1.45, y2: -0.5 },
      { x1: -1.45, y1: 0.5, x2: 1.45, y2: 0.5 },
    ],
    bodyHeightMm: 1.1,
    bodyBox: { w: 2.9, h: 1.3, shape: "box" },
  },
  {
    key: "TO-220-3",
    name: "TO-220-3 Vertical",
    category: "IC Packages",
    description: "3-pin vertical TO-220 regulator / MOSFET",
    ...BASE_META,
    pads: [
      { number: "1", type: "thru_hole", shape: "rect", x: -2.54, y: 0, w: 1.9, h: 2.2, drill: 1.1, layers: THT_ALL },
      { number: "2", type: "thru_hole", shape: "oval", x: 0, y: 0, w: 1.9, h: 2.2, drill: 1.1, layers: THT_ALL },
      { number: "3", type: "thru_hole", shape: "oval", x: 2.54, y: 0, w: 1.9, h: 2.2, drill: 1.1, layers: THT_ALL },
    ],
    courtyard: { minX: -5.3, minY: -2.8, maxX: 5.3, maxY: 2.2 },
    silkLines: [
      { x1: -5.1, y1: -2.5, x2: 5.1, y2: -2.5 },
      { x1: 5.1, y1: -2.5, x2: 5.1, y2: 1.9 },
      { x1: 5.1, y1: 1.9, x2: -5.1, y2: 1.9 },
      { x1: -5.1, y1: 1.9, x2: -5.1, y2: -2.5 },
    ],
    bodyHeightMm: 15.0,
    bodyBox: { w: 10.0, h: 4.5, shape: "box" },
  },
  soicPackage(8),
  soicPackage(14),
  soicPackage(16),
  dipPackage(8),
  dipPackage(16),
  // Connectors
  pinHeader(2, 1),
  pinHeader(4, 1),
  pinHeader(6, 1),
  pinHeader(8, 1),
  pinHeader(4, 2),
  screwTerminal(2),
  screwTerminal(3),
  jstXh(2),
  jstXh(3),
  jstXh(4),
  {
    key: "USB_C_Receptacle_Basic",
    name: "USB-C Receptacle (Basic)",
    category: "Connectors",
    description: "Simplified 6-pin USB-C power/data breakout footprint",
    ...BASE_META,
    pads: [
      { number: "VBUS", type: "smd", shape: "roundrect", x: -2.4, y: -2.8, w: 0.7, h: 1.2, layers: SMD_F },
      { number: "D-", type: "smd", shape: "roundrect", x: -0.8, y: -2.8, w: 0.5, h: 1.2, layers: SMD_F },
      { number: "D+", type: "smd", shape: "roundrect", x: 0.8, y: -2.8, w: 0.5, h: 1.2, layers: SMD_F },
      { number: "GND", type: "smd", shape: "roundrect", x: 2.4, y: -2.8, w: 0.7, h: 1.2, layers: SMD_F },
      { number: "SH1", type: "thru_hole", shape: "oval", x: -4.3, y: 0, w: 1.8, h: 2.4, drill: 1.0, layers: THT_ALL },
      { number: "SH2", type: "thru_hole", shape: "oval", x: 4.3, y: 0, w: 1.8, h: 2.4, drill: 1.0, layers: THT_ALL },
    ],
    courtyard: { minX: -5.4, minY: -3.8, maxX: 5.4, maxY: 4.2 },
    silkLines: [
      { x1: -4.5, y1: -3.2, x2: 4.5, y2: -3.2 },
      { x1: -4.5, y1: 3.8, x2: 4.5, y2: 3.8 },
    ],
    bodyHeightMm: 3.2,
    bodyBox: { w: 8.9, h: 7.3, shape: "box" },
  },
  // Modules
  {
    key: "Module_Arduino_Nano",
    name: "Arduino Nano Module",
    category: "Modules",
    description: "2×15 pin rows at 15.24 mm spacing, 2.54 mm pitch",
    ...BASE_META,
    pads: [
      ...Array.from({ length: 15 }, (_, i) => ({
        number: String(i + 1),
        type: "thru_hole" as const,
        shape: (i === 0 ? "rect" : "circle") as "rect" | "circle",
        x: -7.62,
        y: -17.78 + i * 2.54,
        w: 1.6,
        h: 1.6,
        drill: 0.9,
        layers: THT_ALL,
      })),
      ...Array.from({ length: 15 }, (_, i) => ({
        number: String(30 - i),
        type: "thru_hole" as const,
        shape: "circle" as const,
        x: 7.62,
        y: -17.78 + i * 2.54,
        w: 1.6,
        h: 1.6,
        drill: 0.9,
        layers: THT_ALL,
      })),
    ],
    courtyard: { minX: -9.5, minY: -22.5, maxX: 9.5, maxY: 22.5 },
    silkLines: [
      { x1: -9.0, y1: -21.6, x2: 9.0, y2: -21.6 },
      { x1: 9.0, y1: -21.6, x2: 9.0, y2: 21.6 },
      { x1: 9.0, y1: 21.6, x2: -9.0, y2: 21.6 },
      { x1: -9.0, y1: 21.6, x2: -9.0, y2: -21.6 },
    ],
    bodyHeightMm: 10.0,
    bodyBox: { w: 18.0, h: 43.2, shape: "box" },
  },
  // Mounting Holes
  mountingHole("M2", 2.2),
  mountingHole("M2.5", 2.7),
  mountingHole("M3", 3.2),
];

export function getFootprintDef(key: string): FootprintDef | undefined {
  return FOOTPRINT_LIBRARY.find((f) => f.key === key);
}

export function instantiateFootprint(
  def: FootprintDef,
  ref: string,
  value: string,
  x: number,
  y: number,
  netByPin: Record<string, string> = {}
): PcbFootprint {
  return {
    id: `fp_${Math.random().toString(36).slice(2, 9)}`,
    footprintKey: def.key,
    ref,
    value,
    x,
    y,
    rotation: 0,
    side: "F",
    pads: def.pads.map((p) => ({
      number: p.number,
      type: p.type,
      shape: p.shape,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      drill: p.drill,
      layers: [...p.layers],
      net: netByPin[p.number] ?? "",
    })),
    courtyard: { ...def.courtyard },
    silkLines: def.silkLines.map((l) => ({ ...l })),
    silkCircles: def.silkCircles?.map((c) => ({ ...c })),
    bodyHeightMm: def.bodyHeightMm,
    bodyBox: def.bodyBox ? { ...def.bodyBox } : undefined,
    source: def.source,
    verified: def.verified,
    licence: def.licence,
  };
}
