import { describe, expect, it } from "vitest";
import {
  buildSceneFromSpec,
  computeAutoFrameCamera,
  disposeDirectBuiltScene,
} from "@/lib/studio/direct-assembler";
import { parseIyuCodeToScene } from "@/lib/studio/iyu-executor";
import { getLibraryKeySet, listLibraryKeys } from "@/lib/studio/parts";
import { DRONE_AND_ROBOT_PARTS } from "@/lib/studio/parts/drone-and-robot-pack";
import { buildPartObject3D } from "@/lib/studio/parts/factories-3d";
import {
  ARCHETYPES,
  detectArchetypeFromIdea,
  generateArchetypeSpec,
  repairAndCompleteSpecForArchetype,
  runArchetypeDesignChecks,
} from "@/lib/studio/archetypes";
import { renderGeometryDrawing } from "@/lib/studio/drawing-engine-3d";
import { parseDxfEntities } from "@/lib/studio/drawing-dxf";
import { validateDesignSpec, type DesignSpec } from "@/lib/studio/spec-schema";

describe("3D Concept Studio v2 Upgrade (Phases 0–8)", () => {
  it("Phase 0 fix: parses relaxed JS iyu.* calls (unquoted keys, single quotes, trailing commas) without eval", () => {
    const jsCode = `
      iyu.part("frame_x_quad", { id: 'frame', position: [0, 20, 0], rotation: [0, 0, 0], size: [220, 32, 220], label: 'Quad Frame', });
      iyu.part("motor_brushless", { id: "m1", position: [80, 30, 80], rotation: [0, 0, 0], size: [28, 26, 28], label: "Motor 1" });
    `;
    const parsed = parseIyuCodeToScene(jsCode);
    expect(parsed.parseErrors).toHaveLength(0);
    expect(parsed.parts).toHaveLength(2);
    expect(parsed.parts[0]!.id).toBe("frame");
    expect(parsed.parts[1]!.id).toBe("m1");
  });

  it("Phase 2: direct assembly builds full scene from spec, passes checks, and auto-frames camera", () => {
    const { spec } = generateArchetypeSpec("quadcopter");
    const built = buildSceneFromSpec(spec);

    expect(built.report.status).toBe("ready");
    expect(built.report.ok).toBe(true);
    expect(built.meshCount).toBeGreaterThanOrEqual(spec.parts.length);
    expect(built.report.missingPartIds).toHaveLength(0);
    expect(built.report.nonFinitePartIds).toHaveLength(0);

    const frame = computeAutoFrameCamera(built.report.bounds, 42, 1.44);
    expect(frame.distance).toBeGreaterThan(100);
    expect(frame.position.every((n) => Number.isFinite(n))).toBe(true);

    disposeDirectBuiltScene(built);
  });

  it("Phase 2 failure injection: empty spec reports 'empty' and throwing factory falls back cleanly", () => {
    const emptySpec: DesignSpec = {
      specVersion: 1,
      title: "Empty Concept",
      summary: "No parts yet",
      units: "mm",
      assumptions: [],
      openQuestions: [],
      parts: [],
      connections: [],
      animations: [],
    };
    const emptyBuilt = buildSceneFromSpec(emptySpec);
    expect(emptyBuilt.report.status).toBe("empty");
    expect(emptyBuilt.report.checks.find((c) => c.id === "not_empty")?.passed).toBe(false);

    const { spec } = generateArchetypeSpec("quadcopter");
    const fallbackBuilt = buildSceneFromSpec(spec, {
      factoryOverride: (key, opts) => {
        if (key === "propeller") throw new Error("Simulated factory crash");
        return buildPartObject3D(key, opts);
      },
    });
    expect(fallbackBuilt.fallbackPartIds.length).toBe(4);
    expect(fallbackBuilt.partObjects.size).toBe(spec.parts.length);
    expect(fallbackBuilt.meshCount).toBeGreaterThanOrEqual(spec.parts.length);
    disposeDirectBuiltScene(fallbackBuilt);
  });

  it("Phase 3: includes complete drone + robotics packs and every factory builds finite geometry", () => {
    const keys = new Set(listLibraryKeys());
    expect(keys.size).toBeGreaterThanOrEqual(55);

    for (const part of DRONE_AND_ROBOT_PARTS) {
      expect(keys.has(part.key), `missing library key ${part.key}`).toBe(true);
      const obj = buildPartObject3D(part.key, { size: part.defaultSizeMm, id: part.key });
      let meshes = 0;
      obj.traverse((c) => {
        if ((c as { isMesh?: boolean }).isMesh) meshes++;
      });
      expect(meshes, `factory for ${part.key} must produce >=1 mesh`).toBeGreaterThanOrEqual(1);
    }
  });

  it("Phase 4: quadcopter archetype updates wheelbase instantly, checks prop clearance & CW/CCW", () => {
    const q220 = generateArchetypeSpec("quadcopter", { wheelbaseMm: 220, propDiameterMm: 127 });
    const q250 = generateArchetypeSpec("quadcopter", { wheelbaseMm: 250, propDiameterMm: 127 });
    expect(validateDesignSpec(q220.spec, getLibraryKeySet()).ok).toBe(true);
    expect(validateDesignSpec(q250.spec, getLibraryKeySet()).ok).toBe(true);

    const frame220 = q220.spec.parts.find((p) => p.id === "frame")!;
    const frame250 = q250.spec.parts.find((p) => p.id === "frame")!;
    expect(frame220.size[0]).toBe(220);
    expect(frame250.size[0]).toBe(250);

    // Positive clearance fixture
    const okChecks = runArchetypeDesignChecks(q220.spec, "quadcopter", 650);
    expect(okChecks.checks.find((c) => c.id === "prop_clearance")?.status).toBe("pass");
    expect(okChecks.checks.find((c) => c.id === "cw_ccw_balance")?.status).toBe("pass");
    expect(okChecks.mass.thrustToWeightRatio).toBeGreaterThan(2);

    // Negative clearance fixture (huge props on tiny wheelbase)
    const colliding = generateArchetypeSpec("quadcopter", { wheelbaseMm: 140, propDiameterMm: 180 });
    const badChecks = runArchetypeDesignChecks(colliding.spec, "quadcopter");
    expect(badChecks.checks.find((c) => c.id === "prop_clearance")?.status).toBe("fail");
  });

  it("Phase 4 & 7: repairs unsuitable quadcopter spec (N20 motors, missing props/ESC/battery)", () => {
    const poorQuadFixture: DesignSpec = {
      specVersion: 1,
      title: "Quadcopter Drone",
      summary: "Old buggy quadcopter spec",
      units: "mm",
      assumptions: [],
      openQuestions: [],
      parts: [
        { id: "frame", libraryKey: "chassis_plate", sku: null, label: "Main Frame", role: "structure", generic: true, size: [150, 4, 150], position: [0, 20, 0], rotation: [0, 0, 0], notes: "" },
        { id: "fc", libraryKey: "esp32_devkit", sku: null, label: "Flight Controller", role: "controller", size: [52, 12, 28], position: [0, 28, 0], rotation: [0, 0, 0], notes: "" },
        { id: "m1", libraryKey: "n20_motor", sku: null, label: "Motor 1", role: "actuator", size: [34, 12, 12], position: [60, 26, 60], rotation: [0, 0, 0], notes: "" },
        { id: "m2", libraryKey: "n20_motor", sku: null, label: "Motor 2", role: "actuator", size: [34, 12, 12], position: [-60, 26, 60], rotation: [0, 0, 0], notes: "" },
        { id: "m3", libraryKey: "n20_motor", sku: null, label: "Motor 3", role: "actuator", size: [34, 12, 12], position: [60, 26, -60], rotation: [0, 0, 0], notes: "" },
        { id: "m4", libraryKey: "n20_motor", sku: null, label: "Motor 4", role: "actuator", size: [34, 12, 12], position: [-60, 26, -60], rotation: [0, 0, 0], notes: "" },
      ],
      connections: [{ from: "m1", to: "frame", type: "glue", note: "" }],
      animations: [],
    };

    const repaired = repairAndCompleteSpecForArchetype(poorQuadFixture, "quadcopter");
    expect(repaired.spec.parts.some((p) => p.libraryKey === "n20_motor")).toBe(false);
    expect(repaired.spec.parts.filter((p) => p.libraryKey === "motor_brushless")).toHaveLength(4);
    expect(repaired.spec.parts.filter((p) => p.libraryKey === "propeller")).toHaveLength(4);
    expect(repaired.spec.parts.some((p) => p.role === "driver")).toBe(true);
    expect(repaired.spec.parts.some((p) => p.role === "power")).toBe(true);
    expect(repaired.notes.some((n) => n.includes("Added: 4 propellers"))).toBe(true);
    expect(repaired.notes.some((n) => n.includes("hobby/educational"))).toBe(true);
  });

  it("Phase 5: geometry-projected drawing matches 3D bounds and DXF round-trips through independent parser", () => {
    const { spec } = generateArchetypeSpec("quadcopter", { wheelbaseMm: 220, propDiameterMm: 127 });
    const built = buildSceneFromSpec(spec);
    const draw = renderGeometryDrawing(spec, { sheetSize: "A3", scalePreset: "auto" });

    expect(draw.svg).toContain('data-studio-drawing="v2-geometry"');
    expect(draw.svg).toContain("TOP VIEW");
    expect(draw.svg).toContain("FRONT VIEW");
    expect(draw.svg).toContain("RIGHT SIDE VIEW");
    expect(draw.svg).toContain("ISOMETRIC VIEW");
    expect(draw.edgeCount).toBeGreaterThan(20);

    // Consistency guarantee: drawing overall dimensions match 3D bounding box
    for (let i = 0; i < 3; i++) {
      expect(Math.abs(draw.overallSizeMm[i]! - built.report.bounds.size[i]!)).toBeLessThan(0.5);
    }

    // DXF round-trip test
    const parsedDxf = parseDxfEntities(draw.dxf);
    expect(parsedDxf.lineCount).toBeGreaterThan(20);
    expect(parsedDxf.textCount).toBeGreaterThan(0);
    expect(parsedDxf.layers.has("VISIBLE")).toBe(true);
    expect(parsedDxf.layers.has("TEXT")).toBe(true);

    disposeDirectBuiltScene(built);
  });

  it("Phase 8 soak: 20 varied ideas including brand-styled concepts generate valid specs", () => {
    const ideas = [
      "Quadcopter Drone",
      "FPV racing drone 5 inch",
      "F1 styled RC car",
      "Audi R8 styled RC car",
      "Batmobile styled rover",
      "4WD obstacle avoiding rover",
      "Line follower bot",
      "2DOF robot arm with gripper",
      "Pan-tilt camera gimbal",
      "Basic 6-leg hexapod walker",
      "Mini indoor micro quadcopter",
      "Solar weather station enclosure",
      "Smart desk lamp with servo",
      "Plant watering pump box",
      "Arduino clock stand",
      "Ultrasonic distance scanner",
      "RC drift car",
      "Hexacopter heavy lift drone",
      "Robotic tank rover",
      "Desktop radar mount",
    ];
    const knownKeys = getLibraryKeySet();
    for (const idea of ideas) {
      const arch = detectArchetypeFromIdea(idea);
      expect(ARCHETYPES[arch]).toBeDefined();
      const gen = generateArchetypeSpec(arch, {}, { title: idea });
      const val = validateDesignSpec(gen.spec, knownKeys);
      expect(val.ok, `failed for idea "${idea}" (${arch})`).toBe(true);
    }
  });

  it("Phase 8 perf: measures real build time and mesh budgets for quadcopter and 40-part robot", () => {
    const quad = generateArchetypeSpec("quadcopter");
    const t0 = performance.now();
    const quadBuilt = buildSceneFromSpec(quad.spec);
    const quadMs = performance.now() - t0;
    expect(quadBuilt.report.status).toBe("ready");
    expect(quadMs).toBeLessThan(2000);
    console.log(`[perf] Quadcopter: ${quad.spec.parts.length} parts, ${quadBuilt.meshCount} meshes, ${quadBuilt.triangleCount} tris, ${quadBuilt.drawCalls} draw calls, ${quadMs.toFixed(1)} ms`);
    disposeDirectBuiltScene(quadBuilt);

    // 40-part robot assembly
    const baseParts = Array.from({ length: 40 }, (_, i) => ({
      id: `rp_${i + 1}`,
      libraryKey: i % 4 === 0 ? "wheel" : i % 4 === 1 ? "motor_brushless" : i % 4 === 2 ? "screw_M3" : "bracket_L",
      sku: null,
      label: `Part ${i + 1}`,
      role: "structure" as const,
      size: [24, 20, 24] as [number, number, number],
      position: [(i % 8) * 35 - 120, 15, Math.floor(i / 8) * 35 - 70] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      notes: "",
    }));
    const robotSpec: DesignSpec = {
      specVersion: 1,
      title: "40-Part Stress Robot",
      summary: "Performance benchmark robot",
      units: "mm",
      assumptions: [],
      openQuestions: [],
      parts: baseParts,
      connections: [],
      animations: [],
    };
    const t1 = performance.now();
    const robotBuilt = buildSceneFromSpec(robotSpec);
    const robotMs = performance.now() - t1;
    expect(robotBuilt.report.status).toBe("ready");
    expect(robotMs).toBeLessThan(3000);
    console.log(`[perf] 40-part robot: ${robotSpec.parts.length} parts, ${robotBuilt.meshCount} meshes, ${robotBuilt.triangleCount} tris, ${robotBuilt.drawCalls} draw calls, ${robotMs.toFixed(1)} ms`);
    disposeDirectBuiltScene(robotBuilt);
  });
});
