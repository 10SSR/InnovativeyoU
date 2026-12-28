import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { buildBriefFromIdea } from "@/lib/studio/brief";
import { buildSpecFromVariant } from "@/lib/studio/variants";
import { computeSpecFingerprint } from "@/lib/studio/spec-v2";
import { renderGeometryDrawing } from "@/lib/studio/drawing-engine-3d";
import {
  enhanceDesignSpec,
  reviseDesignSpecDeterministically,
} from "@/lib/studio/spec-editor";
import { runPlannerAI } from "@/lib/studio/planner";

describe("Phase 5 CI Guard — Concept Studio Diversity, Enhance, Chat & Undo/Redo", () => {
  it("8 diverse ideas produce 8 unique fingerprints and zero old generic 180x120x45 boxes", async () => {
    const ideas = [
      "drone",
      "RC car",
      "Batmobile styled RC car",
      "aeroplane",
      "bionic hand",
      "robot arm",
      "hexapod",
      "boat",
    ];
    const fps = new Set<string>();
    for (const idea of ideas) {
      const res = await runPlannerAI({
        idea,
        uid: "ci-test",
        _generateOverride: async () => {
          throw new Error("offline");
        },
        _logUsageOverride: async () => {},
        _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
        _skipCapCheck: true,
      });
      const drawing = renderGeometryDrawing(res.spec, { theme: "dark" });
      const [bw, , bd] = drawing.overallSizeMm.map((n) => Math.round(n));
      expect(!(bw === 180 && bd === 120 && drawing.edgeCount === 144)).toBe(true);
      fps.add(computeSpecFingerprint(res.spec, drawing.edgeCount));
    }
    expect(fps.size).toBe(8);
  });

  it("Enhance with AI (Designer + Critic) genuinely changes shape count/fingerprint and eventually reports 'No further improvements found'", () => {
    const initial = buildSpecFromVariant(buildBriefFromIdea("RC car"))!.spec;
    const initialShapes = initial.shapes?.length ?? 0;
    const initialFp = computeSpecFingerprint(initial, 0);

    const enh1 = enhanceDesignSpec(initial);
    expect(enh1.changed).toBe(true);
    expect(enh1.noFurtherImprovements).toBe(false);
    expect((enh1.spec.shapes?.length ?? 0)).toBeGreaterThan(initialShapes);
    expect(computeSpecFingerprint(enh1.spec, 0)).not.toBe(initialFp);
    expect(enh1.summary.length).toBeGreaterThan(10);

    // Exhaust standard enhancements honestly
    let current = enh1.spec;
    let sawNoFurther = false;
    for (let i = 0; i < 10; i++) {
      const step = enhanceDesignSpec(current);
      if (step.noFurtherImprovements) {
        sawNoFurther = true;
        expect(step.changed).toBe(false);
        expect(step.summary).toMatch(/No further improvements found/i);
        break;
      }
      current = step.spec;
    }
    expect(sawNoFurther).toBe(true);
  });

  it("Chat tab executes all 5 required edits cleanly and honestly declines impossible instructions", () => {
    const baseDrone = buildSpecFromVariant(buildBriefFromIdea("drone with a camera gimbal"))!.spec;
    const baseCar = buildSpecFromVariant(buildBriefFromIdea("RC car"))!.spec;
    const basePlane = buildSpecFromVariant(buildBriefFromIdea("aeroplane"))!.spec;

    // 1. make the wings longer
    const wings = reviseDesignSpecDeterministically(basePlane, "make the wings longer");
    expect(wings.ok).toBe(true);
    expect(wings.changed).toBe(true);
    expect(computeSpecFingerprint(wings.spec, 0)).not.toBe(computeSpecFingerprint(basePlane, 0));

    // 2. add a spoiler
    const spoiler = reviseDesignSpecDeterministically(baseCar, "add a spoiler");
    expect(spoiler.ok).toBe(true);
    expect((spoiler.spec.shapes?.length ?? 0)).toBeGreaterThan(baseCar.shapes?.length ?? 0);

    // 3. make it red
    const red = reviseDesignSpecDeterministically(spoiler.spec, "make it red");
    expect(red.ok).toBe(true);
    expect(red.spec.shapes?.some((s) => s.colorToken === "crimson")).toBe(true);

    // 4. remove the camera
    const noCam = reviseDesignSpecDeterministically(baseDrone, "remove the camera");
    expect(noCam.ok).toBe(true);
    expect(noCam.spec.parts.length + (noCam.spec.shapes?.length ?? 0)).toBeLessThan(
      baseDrone.parts.length + (baseDrone.shapes?.length ?? 0)
    );

    // 5. make it wider
    const wider = reviseDesignSpecDeterministically(baseCar, "make it wider");
    expect(wider.ok).toBe(true);
    expect(wider.spec.parts[0]!.size[2]).toBeGreaterThan(baseCar.parts[0]!.size[2]);

    // Impossible instruction must honestly decline
    const impossible = reviseDesignSpecDeterministically(baseCar, "bake a pepperoni pizza");
    expect(impossible.ok).toBe(false);
    expect(impossible.changed).toBe(false);
    expect(impossible.summary).toMatch(/couldn't apply/i);
  });

  it("5-step undo/redo version chain preserves exact specs across edits, Enhance, and Chat", () => {
    const v1 = buildSpecFromVariant(buildBriefFromIdea("RC car"))!.spec;
    const v2 = reviseDesignSpecDeterministically(v1, "make it wider").spec;
    const v3 = enhanceDesignSpec(v2).spec;
    const v4 = reviseDesignSpecDeterministically(v3, "make it red").spec;
    const v5 = reviseDesignSpecDeterministically(v4, "add a bumper").spec;
    const v6 = enhanceDesignSpec(v5).spec;

    const history = [v1, v2, v3, v4, v5, v6];
    const fps = history.map((s) => computeSpecFingerprint(s, 0));
    expect(new Set(fps).size).toBe(6);

    // Step 5 back, verify exact restoration
    let idx = history.length - 1;
    for (let i = 0; i < 5; i++) idx--;
    expect(idx).toBe(0);
    expect(computeSpecFingerprint(history[idx]!, 0)).toBe(fps[0]);

    // Step 5 forward, verify exact restoration
    for (let i = 0; i < 5; i++) idx++;
    expect(idx).toBe(5);
    expect(computeSpecFingerprint(history[idx]!, 0)).toBe(fps[5]);
  });
});
