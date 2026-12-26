import type { BreadboardSizeId, CanvasPart, CanvasPartKind, CanvasPartProps, PinDef } from "./types";

export const GRID_PITCH = 16; // 16px hole pitch on breadboard & snap grid

export interface CatalogPartMeta {
  kind: CanvasPartKind;
  name: string;
  group: "Boards & Breadboards" | "Passive" | "Output" | "Input" | "Actuators" | "Sensors" | "Display" | "Power & Logic";
  width: number;
  height: number;
  defaultProps: CanvasPartProps;
  verified: false;
  getPins: (props?: CanvasPartProps) => PinDef[];
}

const UNO_PINS: PinDef[] = [
  // Top header: D13 down to D0 (14 pins)
  ...Array.from({ length: 14 }, (_, i) => {
    const pinNum = 13 - i;
    return {
      id: `D${pinNum}`,
      label: `D${pinNum}`,
      x: 56 + i * 14,
      y: 12,
      role: ([3, 5, 6, 9, 10, 11].includes(pinNum) ? "pwm" : "digital") as PinDef["role"],
    };
  }),
  // Bottom header: RESET, 3V3, 5V, GND, GND2, VIN, A0..A5
  { id: "RESET", label: "RST", x: 56, y: 158, role: "digital" },
  { id: "3V3", label: "3V3", x: 70, y: 158, role: "power" },
  { id: "5V", label: "5V", x: 84, y: 158, role: "power" },
  { id: "GND", label: "GND", x: 98, y: 158, role: "gnd" },
  { id: "GND2", label: "GND", x: 112, y: 158, role: "gnd" },
  { id: "VIN", label: "VIN", x: 126, y: 158, role: "power" },
  ...Array.from({ length: 6 }, (_, i) => ({
    id: `A${i}`,
    label: `A${i}`,
    x: 154 + i * 14,
    y: 158,
    role: "analog" as PinDef["role"],
  })),
];

const NANO_PINS: PinDef[] = [
  ...Array.from({ length: 12 }, (_, i) => ({
    id: `D${i + 2}`,
    label: `D${i + 2}`,
    x: 24 + i * 14,
    y: 10,
    role: ([3, 5, 6, 9, 10, 11].includes(i + 2) ? "pwm" : "digital") as PinDef["role"],
  })),
  { id: "5V", label: "5V", x: 24, y: 70, role: "power" },
  { id: "GND", label: "GND", x: 38, y: 70, role: "gnd" },
  { id: "3V3", label: "3V3", x: 52, y: 70, role: "power" },
  { id: "RESET", label: "RST", x: 66, y: 70, role: "digital" },
  { id: "VIN", label: "VIN", x: 80, y: 70, role: "power" },
  ...Array.from({ length: 6 }, (_, i) => ({
    id: `A${i}`,
    label: `A${i}`,
    x: 108 + i * 14,
    y: 70,
    role: "analog" as PinDef["role"],
  })),
];

export function getBreadboardCols(size: BreadboardSizeId = "half400"): number {
  return size === "full830" ? 30 : 20;
}

export function getBreadboardPins(size: BreadboardSizeId = "half400"): PinDef[] {
  const cols = getBreadboardCols(size);
  const pins: PinDef[] = [];
  const startX = 24;

  // Power rails (top: tp = +, tn = -; bottom: bp = +, bn = -)
  for (let c = 0; c < cols; c++) {
    const x = startX + c * GRID_PITCH;
    pins.push({ id: `tp_${c}`, label: "+", x, y: 18, role: "power" });
    pins.push({ id: `tn_${c}`, label: "-", x, y: 34, role: "gnd" });
  }
  // Upper 5-hole strips: a..e
  const upperRows = ["a", "b", "c", "d", "e"];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < cols; c++) {
      pins.push({
        id: `${upperRows[r]}${c + 1}`,
        label: `${upperRows[r]}${c + 1}`,
        x: startX + c * GRID_PITCH,
        y: 64 + r * GRID_PITCH,
        role: "passive",
      });
    }
  }
  // Lower 5-hole strips: f..j (separated by centre gap)
  const lowerRows = ["f", "g", "h", "i", "j"];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < cols; c++) {
      pins.push({
        id: `${lowerRows[r]}${c + 1}`,
        label: `${lowerRows[r]}${c + 1}`,
        x: startX + c * GRID_PITCH,
        y: 164 + r * GRID_PITCH,
        role: "passive",
      });
    }
  }
  // Bottom power rails
  for (let c = 0; c < cols; c++) {
    const x = startX + c * GRID_PITCH;
    pins.push({ id: `bp_${c}`, label: "+", x, y: 258, role: "power" });
    pins.push({ id: `bn_${c}`, label: "-", x, y: 274, role: "gnd" });
  }

  return pins;
}

export const CANVAS_PARTS_CATALOG: CatalogPartMeta[] = [
  {
    kind: "uno",
    name: "Arduino Uno R3",
    group: "Boards & Breadboards",
    width: 264,
    height: 170,
    defaultProps: {},
    verified: false,
    getPins: () => UNO_PINS,
  },
  {
    kind: "nano",
    name: "Arduino Nano",
    group: "Boards & Breadboards",
    width: 204,
    height: 80,
    defaultProps: {},
    verified: false,
    getPins: () => NANO_PINS,
  },
  {
    kind: "breadboard",
    name: "Breadboard",
    group: "Boards & Breadboards",
    width: 356,
    height: 292,
    defaultProps: { breadboardSize: "half400", splitRails: false },
    verified: false,
    getPins: (props) => getBreadboardPins(props?.breadboardSize ?? "half400"),
  },
  {
    kind: "led",
    name: "LED",
    group: "Output",
    width: 40,
    height: 54,
    defaultProps: { ledColor: "red" },
    verified: false,
    getPins: () => [
      { id: "A", label: "Anode (+)", x: 12, y: 50, role: "passive" },
      { id: "K", label: "Cathode (−)", x: 28, y: 50, role: "gnd" },
    ],
  },
  {
    kind: "rgb_led",
    name: "RGB LED",
    group: "Output",
    width: 72,
    height: 56,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "R", label: "R", x: 12, y: 52, role: "passive" },
      { id: "G", label: "G", x: 28, y: 52, role: "passive" },
      { id: "B", label: "B", x: 44, y: 52, role: "passive" },
      { id: "K", label: "GND", x: 60, y: 52, role: "gnd" },
    ],
  },
  {
    kind: "resistor",
    name: "Resistor",
    group: "Passive",
    width: 64,
    height: 26,
    defaultProps: { resistorOhms: 220 },
    verified: false,
    getPins: () => [
      { id: "1", label: "1", x: 0, y: 13, role: "passive" },
      { id: "2", label: "2", x: 64, y: 13, role: "passive" },
    ],
  },
  {
    kind: "capacitor",
    name: "Capacitor",
    group: "Passive",
    width: 40,
    height: 44,
    defaultProps: { capacitanceUf: 10 },
    verified: false,
    getPins: () => [
      { id: "POS", label: "+", x: 12, y: 40, role: "passive" },
      { id: "NEG", label: "−", x: 28, y: 40, role: "gnd" },
    ],
  },
  {
    kind: "diode",
    name: "Diode",
    group: "Passive",
    width: 60,
    height: 24,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "A", label: "A", x: 0, y: 12, role: "passive" },
      { id: "K", label: "K", x: 60, y: 12, role: "passive" },
    ],
  },
  {
    kind: "transistor",
    name: "NPN Transistor",
    group: "Passive",
    width: 52,
    height: 48,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "E", label: "E", x: 10, y: 44, role: "passive" },
      { id: "B", label: "B", x: 26, y: 44, role: "passive" },
      { id: "C", label: "C", x: 42, y: 44, role: "passive" },
    ],
  },
  {
    kind: "button",
    name: "Push Button",
    group: "Input",
    width: 48,
    height: 48,
    defaultProps: { buttonPressed: false },
    verified: false,
    getPins: () => [
      { id: "1", label: "1", x: 8, y: 44, role: "passive" },
      { id: "2", label: "2", x: 40, y: 44, role: "passive" },
    ],
  },
  {
    kind: "switch",
    name: "Slide Switch",
    group: "Input",
    width: 56,
    height: 36,
    defaultProps: { switchOn: false },
    verified: false,
    getPins: () => [
      { id: "1", label: "1", x: 12, y: 32, role: "passive" },
      { id: "C", label: "COM", x: 28, y: 32, role: "passive" },
      { id: "2", label: "2", x: 44, y: 32, role: "passive" },
    ],
  },
  {
    kind: "potentiometer",
    name: "Potentiometer",
    group: "Input",
    width: 60,
    height: 68,
    defaultProps: { potValue: 0.5 },
    verified: false,
    getPins: () => [
      { id: "VCC", label: "VCC", x: 14, y: 64, role: "power" },
      { id: "WIPER", label: "SIG", x: 30, y: 64, role: "analog" },
      { id: "GND", label: "GND", x: 46, y: 64, role: "gnd" },
    ],
  },
  {
    kind: "buzzer",
    name: "Piezo Buzzer",
    group: "Output",
    width: 48,
    height: 54,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "POS", label: "+", x: 16, y: 50, role: "passive" },
      { id: "NEG", label: "−", x: 32, y: 50, role: "gnd" },
    ],
  },
  {
    kind: "servo",
    name: "SG90 Servo",
    group: "Actuators",
    width: 78,
    height: 70,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "SIG", label: "SIG", x: 20, y: 66, role: "pwm" },
      { id: "VCC", label: "5V", x: 36, y: 66, role: "power" },
      { id: "GND", label: "GND", x: 52, y: 66, role: "gnd" },
    ],
  },
  {
    kind: "dc_motor",
    name: "DC Motor",
    group: "Actuators",
    width: 68,
    height: 54,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "POS", label: "+", x: 18, y: 50, role: "passive" },
      { id: "NEG", label: "−", x: 50, y: 50, role: "passive" },
    ],
  },
  {
    kind: "hc_sr04",
    name: "HC-SR04 Ultrasonic",
    group: "Sensors",
    width: 88,
    height: 52,
    defaultProps: { hcDistanceCm: 42 },
    verified: false,
    getPins: () => [
      { id: "VCC", label: "VCC", x: 20, y: 48, role: "power" },
      { id: "TRIG", label: "TRIG", x: 36, y: 48, role: "digital" },
      { id: "ECHO", label: "ECHO", x: 52, y: 48, role: "digital" },
      { id: "GND", label: "GND", x: 68, y: 48, role: "gnd" },
    ],
  },
  {
    kind: "pir",
    name: "PIR Sensor",
    group: "Sensors",
    width: 64,
    height: 56,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "VCC", label: "VCC", x: 16, y: 52, role: "power" },
      { id: "OUT", label: "OUT", x: 32, y: 52, role: "digital" },
      { id: "GND", label: "GND", x: 48, y: 52, role: "gnd" },
    ],
  },
  {
    kind: "ldr",
    name: "LDR Sensor",
    group: "Sensors",
    width: 48,
    height: 44,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "1", label: "1", x: 16, y: 40, role: "passive" },
      { id: "2", label: "2", x: 32, y: 40, role: "passive" },
    ],
  },
  {
    kind: "dht11",
    name: "DHT11 Sensor",
    group: "Sensors",
    width: 58,
    height: 58,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "VCC", label: "VCC", x: 14, y: 54, role: "power" },
      { id: "DATA", label: "DAT", x: 29, y: 54, role: "digital" },
      { id: "GND", label: "GND", x: 44, y: 54, role: "gnd" },
    ],
  },
  {
    kind: "seven_seg",
    name: "7-Segment Display",
    group: "Display",
    width: 64,
    height: 76,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "A", label: "A", x: 14, y: 72, role: "passive" },
      { id: "B", label: "B", x: 32, y: 72, role: "passive" },
      { id: "COM", label: "COM", x: 50, y: 72, role: "gnd" },
    ],
  },
  {
    kind: "lcd_16x2",
    name: "LCD 16x2 (I2C)",
    group: "Display",
    width: 140,
    height: 66,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "GND", label: "GND", x: 32, y: 62, role: "gnd" },
      { id: "VCC", label: "VCC", x: 52, y: 62, role: "power" },
      { id: "SDA", label: "SDA", x: 72, y: 62, role: "i2c" },
      { id: "SCL", label: "SCL", x: 92, y: 62, role: "i2c" },
    ],
  },
  {
    kind: "oled_ssd1306",
    name: "OLED SSD1306",
    group: "Display",
    width: 96,
    height: 62,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "GND", label: "GND", x: 24, y: 58, role: "gnd" },
      { id: "VCC", label: "VCC", x: 40, y: 58, role: "power" },
      { id: "SCL", label: "SCL", x: 56, y: 58, role: "i2c" },
      { id: "SDA", label: "SDA", x: 72, y: 58, role: "i2c" },
    ],
  },
  {
    kind: "relay",
    name: "5V Relay",
    group: "Power & Logic",
    width: 68,
    height: 54,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "VCC", label: "VCC", x: 18, y: 50, role: "power" },
      { id: "IN", label: "IN", x: 34, y: 50, role: "digital" },
      { id: "GND", label: "GND", x: 50, y: 50, role: "gnd" },
    ],
  },
  {
    kind: "shift_register",
    name: "74HC595 Shift Reg",
    group: "Power & Logic",
    width: 84,
    height: 52,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "DATA", label: "DS", x: 18, y: 48, role: "digital" },
      { id: "CLK", label: "SH", x: 36, y: 48, role: "digital" },
      { id: "LATCH", label: "ST", x: 54, y: 48, role: "digital" },
      { id: "GND", label: "GND", x: 70, y: 48, role: "gnd" },
    ],
  },
  {
    kind: "battery",
    name: "Battery Pack (6V)",
    group: "Power & Logic",
    width: 72,
    height: 52,
    defaultProps: {},
    verified: false,
    getPins: () => [
      { id: "POS", label: "+", x: 20, y: 48, role: "power" },
      { id: "NEG", label: "−", x: 52, y: 48, role: "gnd" },
    ],
  },
];

const PART_MAP = new Map<CanvasPartKind, CatalogPartMeta>(
  CANVAS_PARTS_CATALOG.map((p) => [p.kind, p])
);

export function getCatalogPartMeta(kind: CanvasPartKind): CatalogPartMeta {
  return PART_MAP.get(kind) ?? CANVAS_PARTS_CATALOG[0]!;
}

export function getPartDimensions(part: Pick<CanvasPart, "kind" | "props">): { width: number; height: number } {
  const meta = getCatalogPartMeta(part.kind);
  if (part.kind === "breadboard") {
    const cols = getBreadboardCols(part.props?.breadboardSize ?? "half400");
    return { width: 32 + cols * GRID_PITCH, height: meta.height };
  }
  return { width: meta.width, height: meta.height };
}

/**
 * Returns a pin's absolute canvas position taking part position, rotation, and flip into account.
 */
export function getPinWorldPosition(
  part: CanvasPart,
  pinId: string
): { x: number; y: number } | null {
  const meta = getCatalogPartMeta(part.kind);
  const pin = meta.getPins(part.props).find((p) => p.id === pinId);
  if (!pin) return null;

  const { width, height } = getPartDimensions(part);
  const cx = width / 2;
  const cy = height / 2;
  let dx = pin.x - cx;
  const dy = pin.y - cy;
  if (part.flipped) dx = -dx;

  const rad = ((part.rotation % 360) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return {
    x: part.x + cx + dx * cos - dy * sin,
    y: part.y + cy + dx * sin + dy * cos,
  };
}

export function getResistorBands(ohms: number): string[] {
  const colors = ["#111827", "#78350f", "#dc2626", "#f97316", "#facc15", "#16a34a", "#2563eb", "#7c3aed", "#6b7280", "#f8fafc"];
  const safe = Math.max(10, Math.round(ohms));
  const str = String(safe);
  const d1 = Number(str[0] ?? "2");
  const d2 = Number(str[1] ?? "2");
  const mult = Math.max(0, Math.min(6, str.length - 2));
  return [colors[d1] ?? "#dc2626", colors[d2] ?? "#dc2626", colors[mult] ?? "#78350f", "#d4af37"];
}
