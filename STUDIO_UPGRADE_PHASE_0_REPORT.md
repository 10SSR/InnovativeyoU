# STUDIO_UPGRADE_PHASE_0_REPORT

## Phase 0: Reproduce & Inspect

### 1. Root Causes Confirmed from Source Inspection

| # | Bug Reported | Exact Location | Confirmed Cause |
| --- | --- | --- | --- |
| 1 | **Empty 3D view (grid + gold axes only)** | [iyu-executor.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/iyu-executor.ts#L64-L135) | `parseIyuCodeToScene()` extracts `iyu.*(...)` arguments and feeds them into `JSON.parse("[" + rawArgs + "]")`. Builder AI output is valid JavaScript (unquoted object keys, variables, `Math.*`, `for` loops, single quotes) which `validateBuilderCode()` allows, so `JSON.parse()` throws on every call, `catch` silently pushes to `parseErrors`, and **`parsed.parts` ends up empty (`[]`)**. `Studio3DViewer` never checks `parseErrors` or `partObjects.size === 0`. |
| 2 | **Empty build still marked Built / Approved** | [build/route.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/app/api/studio/projects/%5Bid%5D/build/route.ts#L156-L159) | `projectRef.update({ status: staticValidationOk ? "built" : "partial" })` marks a build as `"built"` purely on AST validation of the text string, with **no** runtime scene check confirming mesh count > 0, part ID coverage, finite transforms, or camera framing. Approval and 3D readiness are also conflated. |
| 3 | **Stuck on 3D view / cannot return to 2D Drawing Sheet** | [studio-project-client.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/studio-project-client.tsx#L72-L75) & [L706](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/studio-project-client.tsx#L706) | (a) View mode is local React state only (not persisted in URL `?view=2d` / `?view=3d`), so reloading when `initialBuilds[0]?.finalCode` exists always forces `"3d"`. (b) The render condition `(mainMode === "3d" \|\| mobileTab === "3d") && builtCode` lets a stale `mobileTab === "3d"` keep the 3D view mounted even when desktop `mainMode` is toggled back to `"drawing"`. (c) There is no Error Boundary around `Studio3DViewer` and no "Back to drawing" recovery button. |
| 4 | **Poor Quadcopter spec (N20 gear motors, ESP32 as FC, Glue, missing props/ESC/battery/radio)** | [parts/index.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/parts/index.ts) & [planner.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/planner.ts) | No drone/multirotor parts exist in the library, and there are no domain archetypes, required-role completeness checks, or suitability rules blocking N20 gear motors on a quadcopter. |
| 5 | **Crude 2D drawing** | [drawing-svg.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/drawing-svg.ts) | Projects axis-aligned bounding boxes with static 2D silhouette templates instead of real 3D mesh crease/feature edges, depth/hidden-line occlusion, PCD/diameter dimensions, A4/A3 sheets, and DXF export. |

### 2. Current Parts Library Inventory (28 keys)

**Existing core electronics (14):**
`arduino_uno`, `arduino_nano`, `esp32_devkit`, `raspberry_pi_pico`, `hc_sr04`, `ir_obstacle`, `mpu6050`, `l298n`, `sg90_servo`, `n20_motor`, `wheel`, `cell_18650`, `holder_18650`, `breadboard`

**Existing generic hardware & structural (9):**
`chassis_plate`, `standoff`, `screw`, `wire`, `battery_box`, `switch`, `wing_plate`, `axle`, `shell_body`

**Existing generic primitives (5):**
`box`, `cylinder`, `sphere`, `plate`, `tube`

**Missing drone / multirotor pack (to add in Phase 3):**
`frame_x_quad`, `frame_arm`, `canopy`, `motor_brushless`, `motor_coreless_8520`, `propeller`, `esc_4in1`, `esc_single`, `flight_controller_board`, `pdb`, `battery_lipo`, `xt60`, `battery_strap`, `fpv_camera`, `vtx`, `receiver`, `antenna`, `gps_module`, `buzzer`, `led_strip`, `landing_gear`

**Missing robotics & mechanical pack (to add in Phase 3):**
`chassis_plate_acrylic`, `caster_ball`, `servo_horn`, `arm_link`, `gripper`, `bearing`, `gear`, `pulley`, `timing_belt`, `bracket_L`, `screw_M3`, `nut`, `washer`

### 3. Reproduction Status
- The source bugs above are 100% deterministic and reproducible without needing a live Firestore project: feeding any Builder AI snippet containing unquoted object keys (e.g. `iyu.part("chassis_plate", { id: "p1", position: [0,0,0], rotation: [0,0,0], size: [150,4,150], label: "Main Frame" });`) passes `validateBuilderCode()` yet yields `parts: []` from `parseIyuCodeToScene()`, leaving only the grid and gold axis lines.
- A saved "Quadcopter Drone" fixture will be added in Phase 8 for automated Playwright regression testing with screenshots in `docs/workspace/studio-proof/`.
