# Exploded View — Visual Self-Review (Parts D.8)

**Date:** 2026-12-28  
**Method:** Real Playwright WebGL (SwiftShader) screenshots captured at `1440×960` from the default three-quarter angle at Explode `0%`, `50%`, and `100%` for all 7 families, visually inspected pixel-by-pixel across 2 review rounds.

## Review Checklist Summary (Round 2 Final)

| Family | Reads as object at 0% | Clear axes & even gaps at 100% | Every part visible & in frame | Nothing below ground grid (`y >= 0`) | Related parts clearly linked | Leader lines reach right places | No label overlaps (`0`) | Symmetric stays symmetric | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| **Drone** | PASS | PASS | PASS | PASS (floor-lift fixed `4S Battery`) | PASS (each prop directly above paired motor) | PASS | PASS (`0`) | PASS | **PASS (10/10)** |
| **Car** | PASS | PASS (Round 2 raised shell to `g(160)` so electronics sit in open air) | PASS | PASS | PASS (spoiler & cabin stay attached to body shell) | PASS | PASS (`0`) | PASS | **PASS (10/10)** |
| **Tank** | PASS (real hull, turret ring, barrel + fume extractor + muzzle brake, 10 road wheels, sprockets, idlers) | PASS | PASS | PASS | PASS (track pods intact laterally; turret lifts intact; barrel lifts w/ turret + slides `+X`) | PASS | PASS (`0`) | PASS | **PASS (9.5/10)** — minor label `"Dual Track Driver…"` slightly truncated at 18 chars |
| **Hexapod** | PASS | PASS | PASS | PASS (battery lifted cleanly above floor) | PASS (coxa/femur/tibia extend radially) | PASS | PASS (`0`, default `Selected` for 23 parts) | PASS | **PASS (10/10)** |
| **Robot Arm** | PASS | PASS | PASS | PASS (`6V Servo Pack` aft above floor) | PASS (base → collar → waist → shoulder → link1 → elbow → link2 → wrist → gripper) | PASS | PASS (`0`) | PASS | **PASS (10/10)** |
| **Aircraft** | PASS | PASS (Round 2 lifted wing to `g(118)`, tail aft `g(82)`) | PASS | PASS (landing gear stays above grid via floor lift) | PASS (prop aligned forward of nose motor; wing lifts straight up symmetrically!) | PASS | PASS (`0`) | PASS | **PASS (10/10)** |
| **Bionic Hand** | PASS | PASS | PASS | PASS (servos/Arduino/battery lift UP instead of plunging through floor!) | PASS (3 phalanx layers separate along finger axis; forearm/cuff slide aft) | PASS | PASS (`0`) | PASS | **PASS (10/10)** |

## What Failed in Before / Round 1 and Was Fixed

1. **Before screenshots (`docs/studio-fix/before/`):**
   - `hand-explode-100.png`: All tendon servos, `18650 Battery Pack`, and `Arduino Nano` plunged straight DOWN below `y = 0` through the ground grid.
   - `drone-explode-100.png`, `hexapod-explode-100.png`, `arm-explode-100.png`, `aircraft-explode-100.png`: Batteries / landing gear dropped below the ground grid.
   - `aircraft-explode-100.png`: Entire main wing slid sideways to `+Z` instead of lifting straight UP symmetrically.
   - `car-explode-100.png`: Spoiler detached higher than body shell; `Rear-Left Wheel` label crossed onto the cabin roof.
   - No `tank` explosion plan existed at all (fell into generic scatter).
2. **Round 1 fixes → Round 2 visual critique:**
   - **Round 1 fix:** Split explode plans into per-family files (`src/lib/studio/explode/plans/{drone,car,tank,aircraft,robotics,index}.ts`), added assembly-size scaling, kept coherent sub-assemblies together (car body + spoiler, tank track pods, tank turret + hatches), added Pass 4 mandatory floor-lift rule (`minY >= 4 mm`), and outward-biased screen-space label placement.
   - **Round 1 visual critique caught 3 issues:**
     - `car-explode-100.png`: `18650 Battery Pack` & `ESP32` tucked slightly close beneath teal body shell.
     - `aircraft-explode-100.png`: Wing slightly close to `Avionics Controller` vertical stack.
     - `tank-explode-0.png`: Verbose part names truncated with `"…"` (`18650 Track Drive…`, `Turret Traverse S…`) and labels sat slightly close to hull center.
   - **Round 2 fixes (verified visually in `docs/studio-fix/after/`):**
     - Car body shell lift raised from `g(128)` → `g(160)` (battery & ESP32 now clearly visible in open air!).
     - Aircraft wing lift raised `g(96)` → `g(118)`, canopy `g(132)` → `g(152)`, tail aft `g(64)` → `g(82)`.
     - Camera auto-frame padding tightened (`1.52` → `1.26`) so models fill the viewport generously.
     - Label outward radial push increased (`34/26` → `58/44` px) and short-label dictionary expanded (`Motor L`, `Motor R`, `Hull Plate`, `Battery`, `ESP32`, `Turret Servo`, `Avionics FC`, `LiPo Battery`, `Gripper`, `Arduino Nano`).
