# 200-Design Catalogue, Wiring & Enhance — Final Report

**Date:** 2026-12-28  
**Commits (local, NOT pushed):**
- Part A (`677e693`): Complete electronics layer, terminals, checked netlist, 3D routed cables, Wiring view, 2D wiring SVG/PNG diagram.
- Part B (`8c7e520`): Requirement-checklist Enhance with AI (30/30 tests passing).
- Part C/D (`df74082`): 200 unique original parametric designs, netlists, pin-synced code, typo-tolerant alias search.
- Final UI, contrast fixes, contact sheets & report: committed alongside this file.

---

## 1. Root Cause of the "Electronics only shows just the Arduino Nano" Bug

Full findings saved in [docs/studio-fix/ELECTRONICS_ROOT_CAUSE.md](docs/studio-fix/ELECTRONICS_ROOT_CAUSE.md):
1. **Misclassified motors & actuators:** `classifySpecPart()` in `src/lib/studio/explode/metadata.ts` tagged `motor_brushless`, `n20_motor`, `dc_motor`, and geared motors as `layer: "mechanical"`, hiding them whenever `Electronics only` was pressed.
2. **Exact-ID lookup bug:** `studio-3d-viewer.tsx` ran `assemblyMeta.get(partId.replace(/_(L|R|\d+)$/, ""))` **before** checking `assemblyMeta.get(partId)`. Parts with numeric suffixes (e.g., `servo_1`, `motor_1`) stripped their suffix, missed `assemblyMeta`, defaulted to `layer: "body"`, and disappeared.
3. **Regex substring collision (`"rescue"` → `"esc"`):** Discovered during 200-entry automated netlist testing (`drn-18`: `"Search & Rescue Beacon Hex Frame"` matched `/esc/`!). Fixed with word boundary `/\besc\b/`.
4. **No terminals, netlists, or 3D wires:** Parts lacked terminal coordinates (`VCC`, `GND`, `D5`, `IN1`, `OUT1`), `connections[]` carried no pin/voltage/signal metadata, and zero 3D cables were rendered.
5. **Missing driver/switch in car presets:** `car-variants.ts` lacked `l298n` and a power switch (`box` generic labeled `"Power Switch"`).

**Verified Proof Counts (real Playwright clicks):**
- **Car (`Electronics only`):** `5` electronic parts (`Power Switch`, `Drive Motor`, `L298N Driver`, `18650 Battery Pack`, `ESP32`), `10` routed 3D wires, `10` body/wheel parts hidden.
- **Drone (`Electronics only`):** `8` electronic parts (`4×` brushless motors, `4-in-1 ESC Stack`, `FC`, `Radio Receiver`, `4S Battery`), `12` routed 3D wires, `10` frame/prop parts hidden.
- **Tank (`Wiring view`):** `7` electronic parts spread flat (`Motor L`, `Motor R`, `Dual Track Driver`, `Power Switch`, `Battery`, `ESP32`, `Turret Servo`), `17` routed 3D wires, `38` hull/track parts hidden.
- Screenshots visually verified in `docs/catalogue/electronics-proof/`.

---

## 2. Catalogue Completion Count: **200 / 200 Complete**

| Family | Entries | Status |
|---|---:|---|
| Hypercars (`car_hyper`) | 22 / 22 | `draft` (all 200) |
| Supercars (`car_mid_engine`) | 22 / 22 | `draft` |
| Muscle Cars (`car_muscle`) | 18 / 18 | `draft` |
| Sports & Tuner Cars (`car_sports`) | 18 / 18 | `draft` |
| Off-Road & Special (`car_special`) | 12 / 12 | `draft` |
| Drones (`drone`) | 20 / 20 | `draft` |
| Tanks & Tracked (`tracked`) | 12 / 12 | `draft` |
| Legged Robots (`legged`) | 14 / 14 | `draft` |
| Arms, Hands & Grippers (`arm_hand`) | 10 / 10 | `draft` |
| Mobile & Autonomous Robots (`rover`) | 22 / 22 | `draft` |
| Aircraft & Space (`aircraft`) | 10 / 10 | `draft` |
| Boats & Underwater (`marine`) | 6 / 6 | `draft` |
| Smart Devices & IoT (`device`) | 14 / 14 | `draft` |
| **Total** | **200 / 200** | **`draft`: 200 · `verified`: 0** |

Every entry carries `"Original concept. Not affiliated with any brand."`, real-product/film names strictly as `searchAliases`, zero logos/badges/emblems, and **Shop stays coming soon (zero prices, zero cart buttons on `/catalogue`)**.

---

## 3. Contact Sheets Visually Reviewed (`docs/catalogue/contact-sheets/`)
- `01-catalogue-all-hypercars.png`
- `02-contact-offroad-special.png`
- `03-contact-drones.png`
- `04-contact-tanks-tracked.png`
- `05-contact-legged.png`
- `06-contact-arms-hands.png`
- `07-contact-rovers.png`
- `08-contact-aircraft.png`
- `09-contact-marine.png`
- `10-contact-devices.png`
- `11-detail-spc-11.png` (`Dark Hero Armoured GT` detail page — full 3D viewer, zero-AI colour/scale sliders, `Customise in Studio`, internal electronics & 3D cables visible)

---

## 4. Automated Test & Build Results
- **`tests/unit/catalogue-200.test.ts`:**
  - `200/200` valid `DesignSpec`s (`validateDesignSpec` passes)
  - `200/200` zero-block checked netlists (`buildCheckedNetlist` `ok === true`)
  - `200/200` pin-synced starter code (`netlist.pinMap` matches generated code pins)
  - `200/200` unique geometry fingerprints (`0` duplicates)
  - `43/43` exact & misspelled alias searches pass (including `bugati veyrn`, `koenigseg jsko`, `lamborgini countch`, `mustng 67`, `dodge chalenger`, `skylin r34`, `bionc hand`, `batmobile`, `f1 car`)
- **`tests/unit/studio-electronics-wiring.test.ts`:** `9/9` PASS (caught missing `esc_single` in `buildAircraft`, fixed!)
- **`tests/unit/studio-enhance-30-requests.test.ts`:** `30/30` PASS (multi-part, Hinglish, typos, car-extra blocking, impossible requests, vague clarification, electronics validity)
- **Full Vitest suite:** `60/60` files, `420/420` tests PASS (fixed `toggle_switch` → `"box"` generic primitive across variants & builders so `validateDesignSpec(spec, knownKeys)` passes everywhere).

---

## 5. Honest Weak / Unfinished Areas & Decisions Needed From You
1. **Arduino/ESP32 compiler check:** `arduino-cli` is not installed locally, so all 200 starter sketches are honestly marked **`not compile-checked`**.
2. **Visually similar specialized silhouettes (numerically distinct, could be richer in V2):**
   - `arm-04` (`SCARA`), `arm-05` (`Delta Picker`), and `arm-06` (`Cartesian Gantry`) currently use the 2-link arm template with distinct dimensions rather than dedicated SCARA/Delta/gantry frames.
   - `car_hyper` / `car_mid_engine` cards share clean parametric wedge/extreme-wedge profiles with distinct length/width/height/cabin/wing/colour ratios (contact sheet `01`); deeper bespoke hood/buttress meshes would make adjacent hypercars even more unmistakable.
3. **2D thumbnail palette in light mode:** `makeStudioIsoThumbnail()` renders crisp gold/white CAD wireframes on a true-black background; cards now use `bg-black` so there's no double-border frame. Status banner and `Draft` badge light-mode text contrast were fixed (`text-green-800 dark:text-green-300`, `text-amber-800 dark:text-amber-300`).
4. **Live AI key (`GEMINI_API_KEY`):** Still empty/missing in `.env.local` — Enhance checklist tests and partial catalogue matching ran deterministically without live Gemini calls.
5. **Admin `verified` workflow:** All 200 entries start strictly as `draft`. Confirm if you want a dedicated `/admin/catalogue` toggle button to promote designs to `verified` after physical build tests.
6. **Top navbar link:** `/catalogue` is live directly at `http://localhost:3000/catalogue`; confirm where you want it linked inside the global navbar/workspace menu (left untouched here to avoid unintended chrome edits).
7. **Git push:** All parts are committed locally only — say `PUSH` whenever you want them pushed to `origin/main`.
