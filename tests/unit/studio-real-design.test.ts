import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { buildBriefFromIdea } from "@/lib/studio/brief";
import { buildStudioCacheKey, computeSpecFingerprint, validateAndFixShapes } from "@/lib/studio/spec-v2";
import { buildSceneFromSpec, disposeDirectBuiltScene } from "@/lib/studio/direct-assembler";
import { renderGeometryDrawing } from "@/lib/studio/drawing-engine-3d";
import { runDeterministicCritic } from "@/lib/studio/critic";
import { runPlannerAI } from "@/lib/studio/planner";
import { getLibraryKeySet } from "@/lib/studio/parts";
import { validateDesignSpec } from "@/lib/studio/spec-schema";
import { buildSpecFromVariant } from "@/lib/studio/variants";

const PHASE0_SIXTEEN_IDEAS = [
  "bionic hand",
  "aeroplane",
  "robot",
  "robot arm",
  "hexapod robot",
  "quadruped dog robot",
  "humanoid robot",
  "tank rover",
  "quadcopter drone",
  "hexacopter drone",
  "fixed-wing drone",
  "RC car",
  "Batmobile styled RC car",
  "Audi R8 styled RC car",
  "pickup truck RC",
  "boat",
];

const EXTRA_FOUR_IDEAS = [
  "drone with a camera gimbal",
  "dark gothic car with big tail fins",
  "mid-engine supercar",
  "bionic hand with 5 fingers",
];

describe("Concept Studio Real Design (Phases 0–7)", () => {
  const knownKeys = getLibraryKeySet();

  it("Brief step maps synonyms accurately, preserves style keywords, and sends unknown objects to freeform", () => {
    expect(buildBriefFromIdea("BIONICC HAND").family).toBe("hand");
    expect(buildBriefFromIdea("AEROPLANE").family).toBe("aircraft");
    expect(buildBriefFromIdea("ROBOT").family).toBe("humanoid");
    expect(buildBriefFromIdea("bot dog").family).toBe("quadruped");
    expect(buildBriefFromIdea("Batmobile styled RC car").family).toBe("car");
    expect(buildBriefFromIdea("Batmobile styled RC car").style_keywords).toContain("batmobile");
    expect(buildBriefFromIdea("Audi R8 styled RC car").style_keywords).toContain("r8");
    expect(buildBriefFromIdea("completely unrecognisable xyzw thingamajig").family).toBe("freeform");
  });

  it("Cache key strictly separates different ideas and matches identical normalized ideas", () => {
    const k1 = buildStudioCacheKey({ idea: "Batmobile styled RC car", specVersion: 2 });
    const k2 = buildStudioCacheKey({ idea: "Audi R8 styled RC car", specVersion: 2 });
    const k3 = buildStudioCacheKey({ idea: "BIONICC HAND", specVersion: 2 });
    const k4 = buildStudioCacheKey({ idea: "  bionicc   hand ", specVersion: 2 });

    expect(k1).not.toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k2).not.toBe(k3);
    expect(k3).toBe(k4);
  });

  it("Freeform shapes[] validator clamps bounds, grounds vehicles, and flags symmetry notes", () => {
    const { shapes, issues } = validateAndFixShapes(
      [
        {
          id: "wheel_test",
          kind: "cylinder",
          label: "Floating wheel",
          group: "wheels",
          materialRole: "rubber",
          colorToken: "unknown_color",
          position: [0, 80, 50],
          rotation: [0, 0, 0],
          size: [20, 40, 40],
        },
        {
          id: "wheel_test",
          kind: "box",
          label: "Duplicate id body",
          group: "body",
          materialRole: "body",
          colorToken: "stealth",
          position: [0, 100, 0],
          rotation: [0, 0, 0],
          size: [200, 30, 100],
        },
      ],
      { family: "car" }
    );
    expect(shapes[0]!.id).not.toBe(shapes[1]!.id);
    expect(shapes[0]!.colorToken).toBe("rubber");
    // Grounded: lowest bottom y == 0
    const minBottom = Math.min(...shapes.map((s) => s.position[1] - s.size[1] / 2));
    expect(Math.abs(minBottom)).toBeLessThan(0.5);
    expect(issues.some((i) => i.severity === "FIXED")).toBe(true);
    expect(issues.some((i) => i.severity === "NOTE")).toBe(true);
  });

  it("All 16 Phase 0 ideas + 4 extra ideas produce valid specs with shapes[], distinct cars & drones, and ZERO old 180x120x45 generic boxes", () => {
    const allTwenty = [...PHASE0_SIXTEEN_IDEAS, ...EXTRA_FOUR_IDEAS];
    const table: Array<{
      idea: string;
      family: string;
      variant: string;
      parts: number;
      shapes: number;
      bbox: string;
      edges: number;
      fingerprint: string;
    }> = [];

    for (const idea of allTwenty) {
      const brief = buildBriefFromIdea(idea);
      const built = buildSpecFromVariant(brief);
      expect(built, `idea "${idea}" should match a rich family variant`).not.toBeNull();
      const spec = built!.spec;
      expect(validateDesignSpec(spec, knownKeys).ok, `spec invalid for "${idea}"`).toBe(true);
      expect(spec.parts.length + (spec.shapes?.length ?? 0)).toBeGreaterThanOrEqual(8);

      // Run deterministic Critic
      const crit = runDeterministicCritic(spec, brief, { maxLoops: 2 });
      expect(crit.ok, `critic failed for "${idea}": ${JSON.stringify(crit.issues)}`).toBe(true);

      // Render real 3D scene + CAD projected edge drawing
      const scene = buildSceneFromSpec(crit.patchedSpec, { includeEdges: true });
      const drawing = renderGeometryDrawing(crit.patchedSpec, { theme: "dark" });
      const [bw, bh, bd] = drawing.overallSizeMm.map((n) => Math.round(n));
      const fp = computeSpecFingerprint(crit.patchedSpec, drawing.edgeCount);

      // Must NEVER match the old generic 180x120x45 / 144-edge box!
      expect(!(bw === 180 && bd === 120 && drawing.edgeCount === 144)).toBe(true);

      table.push({
        idea,
        family: crit.patchedSpec.family ?? brief.family,
        variant: crit.patchedSpec.variant ?? built!.variantId,
        parts: crit.patchedSpec.parts.length,
        shapes: crit.patchedSpec.shapes?.length ?? 0,
        bbox: `${bw}x${bh}x${bd}`,
        edges: drawing.edgeCount,
        fingerprint: fp,
      });

      disposeDirectBuiltScene(scene);
    }

    console.log("GAUNTLET_20_RESULTS:", JSON.stringify(table, null, 2));

    // Car variants: Batmobile vs Audi R8 vs plain RC car MUST be 3 distinct variants & silhouettes!
    const bat = table.find((r) => r.idea === "Batmobile styled RC car")!;
    const r8 = table.find((r) => r.idea === "Audi R8 styled RC car")!;
    const rc = table.find((r) => r.idea === "RC car")!;
    expect(new Set([bat.variant, r8.variant, rc.variant]).size).toBe(3);
    expect(new Set([bat.fingerprint, r8.fingerprint, rc.fingerprint]).size).toBe(3);
    expect(new Set([bat.bbox, r8.bbox, rc.bbox]).size).toBe(3);
    expect(new Set([bat.edges, r8.edges, rc.edges]).size).toBe(3);

    // Drone variants: quadcopter vs hexacopter vs fixed-wing vs camera gimbal MUST be 4 distinct variants!
    const q = table.find((r) => r.idea === "quadcopter drone")!;
    const h = table.find((r) => r.idea === "hexacopter drone")!;
    const fw = table.find((r) => r.idea === "fixed-wing drone")!;
    const g = table.find((r) => r.idea === "drone with a camera gimbal")!;
    expect(new Set([q.variant, h.variant, fw.variant, g.variant]).size).toBe(4);
    expect(new Set([q.fingerprint, h.fingerprint, fw.fingerprint, g.fingerprint]).size).toBe(4);

    // BIONIC HAND, AEROPLANE, ROBOT MUST be completely different from each other!
    const hand = table.find((r) => r.idea === "bionic hand")!;
    const plane = table.find((r) => r.idea === "aeroplane")!;
    const bot = table.find((r) => r.idea === "robot")!;
    expect(new Set([hand.fingerprint, plane.fingerprint, bot.fingerprint]).size).toBe(3);
    expect(new Set([hand.bbox, plane.bbox, bot.bbox]).size).toBe(3);
  });

  it("Forced AI failure returns honest provenance rung='archetype' with reasons and never throws raw error", async () => {
    const res = await runPlannerAI({
      idea: "Batmobile styled RC car",
      uid: "u-fail",
      _generateOverride: async () => {
        throw new Error("429 RESOURCE_EXHAUSTED");
      },
      _logUsageOverride: async () => {},
      _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
      _skipCapCheck: true,
    });
    expect(res.provenance.rung).toBe("archetype");
    expect(res.spec.provenance?.rung).toBe("archetype");
    expect(res.spec.variant).toBe("dark_hero_gt");
    expect(res.provenance.requestId).toMatch(/^REF-/);
    expect(res.spec.assumptions.some((a) => /no brand logos/i.test(a))).toBe(true);
  });

  it("Truly unrecognisable object returns rung='generic' clearly labelled 'Block layout'", async () => {
    const res = await runPlannerAI({
      idea: "xyzw thingamajig",
      uid: "u-gen",
      _generateOverride: async () => {
        throw new Error("offline");
      },
      _logUsageOverride: async () => {},
      _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
      _skipCapCheck: true,
    });
    expect(res.provenance.rung).toBe("generic");
    expect(res.spec.variant).toBe("block_layout");
    expect(res.spec.summary).toContain("Block layout");
    expect(res.provenance.reasons).toContain("no_family_match");
  });

  it("Fixture AI call returns provenance rung='ai' and Critic passes", async () => {
    const specPayload = buildSpecFromVariant(buildBriefFromIdea("Audi R8 styled RC car"))!.spec;
    const res = await runPlannerAI({
      idea: "Audi R8 styled RC car",
      uid: "u-ai",
      _generateOverride: async () => ({
        text: JSON.stringify({ needsMoreInfo: false, spec: specPayload }),
        usageMetadata: { promptTokenCount: 800, candidatesTokenCount: 600, totalTokenCount: 1400 },
      }),
      _logUsageOverride: async () => {},
      _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
      _skipCapCheck: true,
    });
    expect(res.provenance.rung).toBe("ai");
    expect(res.spec.provenance?.rung).toBe("ai");
    expect(res.spec.variant).toBe("mid_engine_coupe");
  });
});
