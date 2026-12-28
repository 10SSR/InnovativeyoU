# Root Cause — "Electronics only shows just the Arduino Nano"

**Date:** 2026-12-28

1. **Misclassified motors & actuators (`src/lib/studio/explode/metadata.ts` lines 58–59):**
   - `classifySpecPart()` matched `/motor_brushless|brushless|thruster|pusher/` and `/wheel|axle|track|gear|n20|dc_motor|hub/` as `layer: "mechanical"`, so EVERY DC motor, N20 geared motor, and brushless motor disappeared when clicking `Electronics only`.
2. **Exact-ID lookup bug (`src/components/studio/studio-3d-viewer.tsx` line 814):**
   - `applyQuickView()` ran `assemblyMeta.get(partId.replace(/_(L|R|\d+)$/, ""))` **before** checking `assemblyMeta.get(partId)`. Parts with numeric suffixes (like `servo_1`, `motor_1`, `sensor_1`) stripped their suffix, missed `assemblyMeta`, defaulted to `layer: "body"`, and got hidden!
3. **Zero terminals & zero 3D wires:**
   - Electronic parts had no terminal coordinates (`VCC`, `GND`, `D5`, `IN1`, `OUT1`, etc.).
   - `connections[]` carried only `{ from, to, type, note }` (no pin names, signal types, voltages, or wire colours).
   - `direct-assembler.ts` and `studio-3d-viewer.tsx` rendered zero 3D cables.
4. **Incomplete base spec electronics:**
   - Some car presets lacked a motor driver (`l298n`/`tb6612`), power switch (`toggle_switch`), or voltage regulation path.
5. **No Wiring view, connection highlight, or 2D wiring diagram:**
   - Users could not spread electronics flat, click a wire to inspect `"Nano D5 → L298N ENA"`, or export a 2D SVG/PNG schematic from the same netlist.
