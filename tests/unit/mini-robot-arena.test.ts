import { describe, expect, it } from "vitest";
import { ARENA_PRESETS, raycastDistance, stepRobot } from "@/lib/mini/robot-arena";

describe("Mini Phase 3: Robot Arena 2D Physics", () => {
  it("computes exact raycast distance to a wall", () => {
    const dist = raycastDistance(0, 0, 0, [{ x1: 100, y1: -50, x2: 100, y2: 50 }], 200);
    expect(dist).toBeCloseTo(100, 3);
  });

  it("is deterministic for identical initial state and inputs", () => {
    const arena = ARENA_PRESETS[0]!;
    const init = {
      x: arena.start.x,
      y: arena.start.y,
      theta: arena.start.theta,
      leftVel: 0,
      rightVel: 0,
      timeS: 0,
      collisions: 0,
      ultrasonicCm: 80,
      lineError: 0,
      bumped: false,
    };
    const a = stepRobot(init, arena, 0.8, 0.5, 0.04);
    const b = stepRobot(init, arena, 0.8, 0.5, 0.04);
    expect(a).toEqual(b);
    expect(a.x).toBeGreaterThan(init.x);
  });
});
