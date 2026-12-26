import type { CircuitCanvasState } from "./types";

// Real ATmega328P machine code: sets DDRB bit 5 (D13) output and toggles PORTB bit 5 in a loop
export const DEMO_BLINK_HEX = [
  ":0E00000080E284B980E285B9000080E085B9FBCF5A",
  ":00000001FF",
].join("\n");

export interface CircuitExample {
  id: string;
  name: string;
  description: string;
  state: CircuitCanvasState;
}

export const CIRCUIT_EXAMPLES: CircuitExample[] = [
  {
    id: "blink",
    name: "Blink an LED",
    description: "Uno D13 → 220Ω resistor → red LED → GND on a breadboard.",
    state: {
      name: "Blink an LED",
      board: "uno",
      exampleId: "blink",
      hexCode: DEMO_BLINK_HEX,
      parts: [
        { id: "uno1", kind: "uno", x: 40, y: 120, rotation: 0, flipped: false, props: {} },
        { id: "bb1", kind: "breadboard", x: 350, y: 80, rotation: 0, flipped: false, props: { breadboardSize: "half400", splitRails: false } },
        { id: "r1", kind: "resistor", x: 406, y: 147, rotation: 0, flipped: false, props: { resistorOhms: 220 } },
        { id: "led1", kind: "led", x: 458, y: 110, rotation: 0, flipped: false, props: { ledColor: "red" } },
      ],
      wires: [
        { id: "w1", from: { partId: "uno1", pinId: "D13" }, to: { partId: "r1", pinId: "1" }, color: "#f97316", bendPoints: [{ x: 96, y: 86 }, { x: 406, y: 86 }] },
        { id: "w2", from: { partId: "r1", pinId: "2" }, to: { partId: "led1", pinId: "A" }, color: "#ef4444", bendPoints: [] },
        { id: "w3", from: { partId: "led1", pinId: "K" }, to: { partId: "uno1", pinId: "GND" }, color: "#111827", bendPoints: [{ x: 486, y: 318 }, { x: 138, y: 318 }] },
      ],
    },
  },
  {
    id: "button-led",
    name: "Button controls an LED",
    description: "Press the push button right on the canvas to light the green LED.",
    state: {
      name: "Button controls an LED",
      board: "uno",
      exampleId: "button-led",
      hexCode: DEMO_BLINK_HEX,
      parts: [
        { id: "uno1", kind: "uno", x: 40, y: 120, rotation: 0, flipped: false, props: {} },
        { id: "bb1", kind: "breadboard", x: 350, y: 80, rotation: 0, flipped: false, props: { breadboardSize: "half400", splitRails: false } },
        { id: "btn1", kind: "button", x: 410, y: 130, rotation: 0, flipped: false, props: { buttonPressed: false } },
        { id: "r1", kind: "resistor", x: 490, y: 162, rotation: 0, flipped: false, props: { resistorOhms: 220 } },
        { id: "led1", kind: "led", x: 548, y: 125, rotation: 0, flipped: false, props: { ledColor: "green" } },
      ],
      wires: [
        { id: "w1", from: { partId: "uno1", pinId: "D2" }, to: { partId: "btn1", pinId: "1" }, color: "#3b82f6", bendPoints: [] },
        { id: "w2", from: { partId: "btn1", pinId: "2" }, to: { partId: "uno1", pinId: "GND" }, color: "#111827", bendPoints: [] },
        { id: "w3", from: { partId: "uno1", pinId: "D13" }, to: { partId: "r1", pinId: "1" }, color: "#f97316", bendPoints: [] },
        { id: "w4", from: { partId: "r1", pinId: "2" }, to: { partId: "led1", pinId: "A" }, color: "#22c55e", bendPoints: [] },
        { id: "w5", from: { partId: "led1", pinId: "K" }, to: { partId: "uno1", pinId: "GND2" }, color: "#111827", bendPoints: [] },
      ],
    },
  },
  {
    id: "pot-servo",
    name: "Potentiometer turns a servo",
    description: "Drag the potentiometer knob on the canvas to rotate the SG90 servo horn.",
    state: {
      name: "Potentiometer turns a servo",
      board: "uno",
      exampleId: "pot-servo",
      hexCode: DEMO_BLINK_HEX,
      parts: [
        { id: "uno1", kind: "uno", x: 40, y: 120, rotation: 0, flipped: false, props: {} },
        { id: "pot1", kind: "potentiometer", x: 380, y: 140, rotation: 0, flipped: false, props: { potValue: 0.5 } },
        { id: "srv1", kind: "servo", x: 500, y: 140, rotation: 0, flipped: false, props: {} },
      ],
      wires: [
        { id: "w1", from: { partId: "uno1", pinId: "5V" }, to: { partId: "pot1", pinId: "VCC" }, color: "#ef4444", bendPoints: [] },
        { id: "w2", from: { partId: "uno1", pinId: "GND" }, to: { partId: "pot1", pinId: "GND" }, color: "#111827", bendPoints: [] },
        { id: "w3", from: { partId: "pot1", pinId: "WIPER" }, to: { partId: "uno1", pinId: "A0" }, color: "#eab308", bendPoints: [] },
        { id: "w4", from: { partId: "uno1", pinId: "D9" }, to: { partId: "srv1", pinId: "SIG" }, color: "#f97316", bendPoints: [] },
        { id: "w5", from: { partId: "uno1", pinId: "5V" }, to: { partId: "srv1", pinId: "VCC" }, color: "#ef4444", bendPoints: [] },
        { id: "w6", from: { partId: "uno1", pinId: "GND2" }, to: { partId: "srv1", pinId: "GND" }, color: "#111827", bendPoints: [] },
      ],
    },
  },
  {
    id: "ultrasonic",
    name: "Ultrasonic distance on serial",
    description: "Adjust the HC-SR04 target distance to see echo pulse readings.",
    state: {
      name: "Ultrasonic distance on serial",
      board: "uno",
      exampleId: "ultrasonic",
      hexCode: DEMO_BLINK_HEX,
      parts: [
        { id: "uno1", kind: "uno", x: 40, y: 120, rotation: 0, flipped: false, props: {} },
        { id: "hc1", kind: "hc_sr04", x: 400, y: 140, rotation: 0, flipped: false, props: { hcDistanceCm: 42 } },
      ],
      wires: [
        { id: "w1", from: { partId: "uno1", pinId: "5V" }, to: { partId: "hc1", pinId: "VCC" }, color: "#ef4444", bendPoints: [] },
        { id: "w2", from: { partId: "uno1", pinId: "D7" }, to: { partId: "hc1", pinId: "TRIG" }, color: "#3b82f6", bendPoints: [] },
        { id: "w3", from: { partId: "uno1", pinId: "D8" }, to: { partId: "hc1", pinId: "ECHO" }, color: "#22c55e", bendPoints: [] },
        { id: "w4", from: { partId: "uno1", pinId: "GND" }, to: { partId: "hc1", pinId: "GND" }, color: "#111827", bendPoints: [] },
      ],
    },
  },
  {
    id: "rgb-mixer",
    name: "RGB colour mixer",
    description: "Uno PWM pins D9/D10/D11 driving an RGB LED through series resistors.",
    state: {
      name: "RGB colour mixer",
      board: "uno",
      exampleId: "rgb-mixer",
      hexCode: DEMO_BLINK_HEX,
      parts: [
        { id: "uno1", kind: "uno", x: 40, y: 120, rotation: 0, flipped: false, props: {} },
        { id: "bb1", kind: "breadboard", x: 350, y: 80, rotation: 0, flipped: false, props: { breadboardSize: "half400", splitRails: false } },
        { id: "rgb1", kind: "rgb_led", x: 480, y: 125, rotation: 0, flipped: false, props: {} },
      ],
      wires: [
        { id: "w1", from: { partId: "uno1", pinId: "D9" }, to: { partId: "rgb1", pinId: "R" }, color: "#ef4444", bendPoints: [] },
        { id: "w2", from: { partId: "uno1", pinId: "D10" }, to: { partId: "rgb1", pinId: "G" }, color: "#22c55e", bendPoints: [] },
        { id: "w3", from: { partId: "uno1", pinId: "D11" }, to: { partId: "rgb1", pinId: "B" }, color: "#3b82f6", bendPoints: [] },
        { id: "w4", from: { partId: "rgb1", pinId: "K" }, to: { partId: "uno1", pinId: "GND" }, color: "#111827", bendPoints: [] },
      ],
    },
  },
];
