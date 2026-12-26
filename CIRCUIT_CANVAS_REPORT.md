# CIRCUIT_CANVAS_REPORT.md — Drag-and-Drop Circuit Simulator

## What Now Works
- **Real SVG Drag-and-Drop Canvas** (`src/components/workspace/sim-canvas/circuit-simulator-canvas.tsx`):
  - Pan (drag background), Zoom (mouse wheel + `+/-`/Fit buttons), dot grid.
  - Drag parts from the searchable grouped Parts Bin directly onto the canvas (AND tap-to-select + click-canvas-to-place for touch/accessibility).
  - Select (click / Shift+click multi-select), move, rotate (`R` key & button, 90° steps), flip, delete (`Delete` key), duplicate/copy/paste (`Ctrl+C`/`V`), keyboard nudging (Arrow keys), Undo/Redo.
  - **Wire drawing:** click pin → bend points → target pin, wire colour picker (auto red for 5V/VIN, black for GND), hover highlights entire net, click wire to select/delete, live HIGH wire highlighting when running.
  - **Breadboard & Boards:** Arduino Uno R3 & Nano with labelled pins (`D0–D13`, `A0–A5`, `5V`, `3V3`, `GND`, `VIN`, `RST`), breadboard (`half400` & `full830`) with true 5-hole strip connectivity (`a–e` separate from `f–j`) and continuous/split power rail option.
  - **Union-Find Netlist & Live Design Checks** (`src/lib/workspace/sim/canvas/netlist.ts`): computes real nets from strips, snapped pins, and wires; flags shorted 5V–GND, multiple MCU pins shorted, and floating LED pins.
  - **5 Real Pre-built Examples** (`src/lib/workspace/sim/canvas/examples.ts`): Blink an LED, Button controls an LED, Potentiometer turns a servo, Ultrasonic distance on serial, RGB colour mixer.
  - **Bottom Collapsible Tabs:** Code (Intel HEX on `avr8js`, honest message about custom compile), Serial monitor, Pins & logic analyser (waveform), Analog probe (RC transient solver).
  - **Autosave & Exports:** `localStorage` autosave/restore, Export SVG, Export Netlist CSV, Export JSON.

## Parts with Real Recognizable SVG Drawings
All 25 catalog entries (`part-drawing.tsx`): Arduino Uno R3, Arduino Nano, Breadboard (with real holes & rails), LED (with glow halo), RGB LED, Resistor (with real colour bands), Capacitor, Diode, NPN Transistor, Push Button (pressable on canvas), Slide Switch (toggleable on canvas), Potentiometer (rotating knob), Piezo Buzzer (sound rings), SG90 Servo (rotating horn), DC Motor, HC-SR04 Ultrasonic (two transducers + distance readout), LCD 16×2, OLED SSD1306, Battery Pack (6V), plus labeled modules for PIR, LDR, DHT11, 7-Segment, 5V Relay, 74HC595 Shift Register.

## Known Limits / Honest Notes
- Custom cloud C++ compilation is not configured (no paid compile server); pre-compiled Intel HEX examples run immediately on `avr8js`.
- Playwright visual proof screenshots (`docs/workspace/circuit-sim-proof/`) were not generated in this pass because Playwright browser binaries were not launched automatically; run `npm run test:e2e` locally to verify interactively.
- All parts carry `"Not verified, check the datasheet"`.

## Verification
- `npx vitest run tests/unit/circuit-canvas-netlist.test.ts`
- `npm run typecheck`
- `npx eslint src/lib/workspace/sim/canvas src/components/workspace/sim-canvas src/components/mini/circuit-sim-client.tsx`
- `npm run build`
