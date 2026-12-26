export type SimCanvasBoardId = "uno" | "nano";
export type BreadboardSizeId = "full830" | "half400";

export type CanvasPartKind =
  | "uno"
  | "nano"
  | "breadboard"
  | "led"
  | "rgb_led"
  | "resistor"
  | "button"
  | "switch"
  | "potentiometer"
  | "buzzer"
  | "servo"
  | "dc_motor"
  | "seven_seg"
  | "lcd_16x2"
  | "oled_ssd1306"
  | "hc_sr04"
  | "pir"
  | "ldr"
  | "dht11"
  | "relay"
  | "shift_register"
  | "battery"
  | "capacitor"
  | "diode"
  | "transistor";

export interface PinDef {
  id: string;
  label: string;
  /** Local offset relative to part origin (px) */
  x: number;
  y: number;
  role: "power" | "gnd" | "digital" | "analog" | "pwm" | "passive" | "i2c";
}

export interface CanvasPartProps {
  resistorOhms?: number;
  ledColor?: "red" | "green" | "blue" | "yellow" | "white";
  buttonPressed?: boolean;
  switchOn?: boolean;
  potValue?: number; // 0..1
  hcDistanceCm?: number; // 2..200
  capacitanceUf?: number;
  splitRails?: boolean;
  breadboardSize?: BreadboardSizeId;
  label?: string;
}

export interface CanvasPart {
  id: string;
  kind: CanvasPartKind;
  x: number;
  y: number;
  rotation: number; // 0 | 90 | 180 | 270
  flipped: boolean;
  props: CanvasPartProps;
}

export interface CanvasWire {
  id: string;
  from: { partId: string; pinId: string };
  to: { partId: string; pinId: string };
  color: string;
  bendPoints: Array<{ x: number; y: number }>;
}

export interface CircuitCanvasState {
  name: string;
  board: SimCanvasBoardId;
  parts: CanvasPart[];
  wires: CanvasWire[];
  hexCode: string;
  exampleId: string | null;
}

export interface CircuitDesignCheck {
  id: string;
  severity: "pass" | "warn" | "fail";
  title: string;
  detail: string;
  partId?: string;
  pinId?: string;
}

export interface NetInfo {
  id: string;
  label: string;
  members: Array<{ partId: string; pinId: string }>;
  is5v: boolean;
  is3v3: boolean;
  isGnd: boolean;
  mcuPins: string[];
}

export interface NetlistResult {
  nets: NetInfo[];
  pinToNet: Map<string, string>; // key = `${partId}:${pinId}` -> netId
  shorted5vGnd: boolean;
  checks: CircuitDesignCheck[];
}
