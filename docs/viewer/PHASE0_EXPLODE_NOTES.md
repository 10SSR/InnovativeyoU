# Phase 0 — Current Exploded View Notes

Date: 2026-12-28
Inspected file: `src/components/studio/studio-3d-viewer.tsx` (lines 346–365)

## How Explode Works Today (Before Fix)

Inside the `requestAnimationFrame` loop (`animate`):

```ts
const exp = explodedRef.current / 100;
for (const [partId, obj] of built.partObjects.entries()) {
  const bp = built.basePositions.get(partId);
  if (!bp) continue;
  const key = String(obj.userData?.libraryKey ?? "");
  const dirVec = bp.clone().sub(center);
  if (key === "propeller") {
    obj.position.set(bp.x + dirVec.x * exp * 0.4, bp.y + exp * 70, bp.z + dirVec.z * exp * 0.4);
  } else if (key === "battery_lipo" || key === "battery_strap") {
    obj.position.set(bp.x, bp.y + exp * 58, bp.z);
  } else if (key === "flight_controller_board") {
    obj.position.set(bp.x, bp.y + exp * 32, bp.z);
  } else if (key === "esc_4in1") {
    obj.position.set(bp.x, bp.y + exp * 16, bp.z);
  } else {
    obj.position.copy(bp).addScaledVector(dirVec, exp * 0.75);
  }
}
```

## Root Causes Found

1. **Radial centroid explosion for non-hardcoded parts:**
   Everything except `propeller`, `battery_lipo`/`battery_strap`, `flight_controller_board`, and `esc_4in1` is pushed blindly along `(basePosition - center) * 0.75 * exp`. On a drone, motors sit at different vertical offsets relative to `center`, so some plunge downward while others rise into the electronics stack. Freeform `shapes[]` (body shells, wings, tail fins, canopies, articulated fingers) scatter individually instead of lifting/moving as coherent groups.
2. **Hardcoded drone-only magic numbers:**
   `+70`, `+58`, `+32`, `+16` mm ignore actual part bounding-box sizes and do not apply to RC cars, hexapods, robot arms, aircraft, or bionic hands.
3. **Electronics stack collapses / collides:**
   `receiver`, `frame_x_quad`, `battery_lipo`, `flight_controller_board`, and `esc_4in1` lack a real ordered stack solver — receivers are pushed radially into motors instead of stacking cleanly above the flight controller.
4. **Props lose parent alignment:**
   Props add `+dirVec.x * 0.4` instead of following their own paired motor straight along +Y, breaking visual pairing between each motor and prop.
5. **No leader lines:**
   Nothing links an exploded part back to its assembled origin.
6. **No camera auto-framing:**
   Increasing Explode pushes outer parts outside the frustum.
7. **Unreadable piling labels:**
   Labels render directly at projected `(0, +12, 0)` with zero collision avoidance, no leader lines, no max cap, no mode toggle (`All` / `Selected only` / `Off`), and verbose `"Suggested Prop 1 (CW)"` names.
8. **Missing 3D visibility / inspection tools:**
   No Hide mode toggle, no hide undo/redo stack, no `Show all (N hidden)` badge, no quick views (`Electronics only`, `Mechanical only`, `X-ray`), no group eye toggles, no `Export: everything / visible only` option, and hidden state is not persisted in History `viewState`.
