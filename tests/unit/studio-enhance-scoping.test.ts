import { describe, expect, it } from "vitest";
import { buildBriefFromIdea } from "@/lib/studio/brief";
import { buildSpecFromVariant } from "@/lib/studio/variants";
import { enhanceDesignSpec } from "@/lib/studio/spec-editor";
import {
  detectDisallowedCarExtrasInShapes,
  getAllowedExtrasForFamily,
  isExtraAllowedForFamily,
} from "@/lib/studio/variants/extras";
import type { DesignSpec } from "@/lib/studio/spec-schema";

const TEST_IDEAS = [
  { label: "tank", idea: "modern battle tank", expectedFamily: "tank" },
  { label: "ww2 tank", idea: "WWII panzer tank", expectedFamily: "tank", expectedVariant: "tank_ww2" },
  { label: "recon tank", idea: "light recon tank", expectedFamily: "tank", expectedVariant: "tank_light_recon" },
  { label: "tank destroyer", idea: "turretless tank destroyer", expectedFamily: "tank", expectedVariant: "tank_destroyer" },
  { label: "rc tank", idea: "RC tank", expectedFamily: "tank" },
  { label: "drone", idea: "quadcopter drone", expectedFamily: "drone" },
  { label: "car", idea: "RC car", expectedFamily: "car" },
  { label: "aircraft", idea: "aeroplane", expectedFamily: "aircraft" },
  { label: "arm", idea: "robot arm", expectedFamily: "robot_arm" },
  { label: "hand", idea: "bionic hand", expectedFamily: "hand" },
  { label: "hexapod", idea: "hexapod robot", expectedFamily: "hexapod" },
  { label: "boat", idea: "RC airboat", expectedFamily: "boat" },
];

describe("Part C — Tank family & family-scoped Enhance with AI", () => {
  it("resolves tank synonyms to real tank family (never car or tank_rover)", () => {
    for (const idea of ["tank", "battle tank", "panzer", "army tank", "RC tank"]) {
      const brief = buildBriefFromIdea(idea);
      expect(brief.family, idea).toBe("tank");
      const built = buildSpecFromVariant(brief);
      expect(built?.spec.family).toBe("tank");
      const labels = (built!.spec.shapes ?? []).map((s) => s.label.toLowerCase()).join(" ");
      expect(labels).toContain("hull");
      expect(labels).toContain("barrel");
      expect(labels).toContain("road wheel");
      expect(labels).toContain("sprocket");
      expect(labels).toContain("idler");
      // No generic car wheels!
      expect(built!.spec.parts.some((p) => p.libraryKey === "wheel")).toBe(false);
    }
  });

  it("blocks car-only extras from non-car families", () => {
    for (const fam of ["tank", "drone", "aircraft", "boat", "robot_arm", "hand", "hexapod", "freeform"]) {
      expect(isExtraAllowedForFamily("spoiler", fam), `spoiler on ${fam}`).toBe(false);
      expect(isExtraAllowedForFamily("skirt", fam), `skirt on ${fam}`).toBe(false);
      expect(isExtraAllowedForFamily("scoop", fam), `scoop on ${fam}`).toBe(false);
    }
    expect(isExtraAllowedForFamily("spoiler", "car")).toBe(true);
    expect(isExtraAllowedForFamily("skirt", "car")).toBe(true);
    expect(isExtraAllowedForFamily("scoop", "car")).toBe(true);
    expect(isExtraAllowedForFamily("smoke_launchers", "tank")).toBe(true);
    expect(isExtraAllowedForFamily("smoke_launchers", "car")).toBe(false);
    expect(isExtraAllowedForFamily("reactive_armor", "tank")).toBe(true);
    expect(isExtraAllowedForFamily("reactive_armor", "drone")).toBe(false);

    // Unknown family returns neutral structural brace only
    const unknownAllowed = getAllowedExtrasForFamily("freeform");
    expect(unknownAllowed.map((e) => e.kind)).toEqual(["structural_brace"]);
  });

  for (const item of TEST_IDEAS) {
    it(`runs Enhance 3x cleanly on ${item.label} with zero disallowed extras or duplicates`, () => {
      const brief = buildBriefFromIdea(item.idea);
      const built = buildSpecFromVariant(brief)!;
      expect(built.spec.family).toBe(item.expectedFamily);
      if (item.expectedVariant) {
        expect(built.spec.variant).toBe(item.expectedVariant);
      }

      let cur: DesignSpec = built.spec;
      const seenKinds = new Set<string>();

      for (let round = 1; round <= 3; round++) {
        const res = enhanceDesignSpec(cur);
        expect(res.ok).toBe(true);
        expect(res.additions.length).toBeLessThanOrEqual(6);

        for (const add of res.additions) {
          expect(
            isExtraAllowedForFamily(add.kind, item.expectedFamily, cur.variant),
            `${add.kind} must be allowed on ${item.expectedFamily}`
          ).toBe(true);
          expect(seenKinds.has(add.kind), `duplicate extra ${add.kind} in round ${round}`).toBe(false);
          expect(add.reason.length).toBeGreaterThan(5);
          seenKinds.add(add.kind);
        }

        // Assert zero car-only extras on non-cars
        const badCarExtras = detectDisallowedCarExtrasInShapes(
          res.spec.shapes ?? [],
          item.expectedFamily
        );
        expect(badCarExtras, `car extras leaked onto ${item.label}: ${badCarExtras.join(", ")}`).toEqual([]);

        // Either genuinely changed OR honestly said "No further improvements found"
        if (!res.changed) {
          expect(res.noFurtherImprovements).toBe(true);
          expect(res.summary.toLowerCase()).toContain("no further improvements");
        } else {
          expect(res.summary.toLowerCase()).toContain("added");
        }
        cur = res.spec;
      }
    });
  }

  it("never stacks tank Enhance #2 extras above the turret/hull onto Enhance #1 extras", () => {
    const brief = buildBriefFromIdea("modern battle tank");
    const built = buildSpecFromVariant(brief)!;
    const baseMaxY = Math.max(...(built.spec.shapes ?? []).map((s) => s.position[1] + s.size[1] / 2));

    const r1 = enhanceDesignSpec(built.spec, { focus: "More armour detail" });
    const r2 = enhanceDesignSpec(r1.spec, { focus: "Turret details" });
    const r3 = enhanceDesignSpec(r2.spec, { focus: "Antenna and lights" });

    // No newly added non-antenna shape may float more than 35mm above the base tank height
    for (const s of r3.spec.shapes ?? []) {
      if (s.id.startsWith("enh_") && !s.id.includes("antenna")) {
        expect(
          s.position[1],
          `Extra ${s.label} floated too high (${s.position[1]} vs baseMaxY ${baseMaxY})`
        ).toBeLessThanOrEqual(baseMaxY + 35);
      }
    }
  });

  it("unknown/freeform family only receives neutral structural braces", () => {
    const customSpec: DesignSpec = {
      specVersion: 1,
      title: "Custom Desk Sculpture",
      summary: "Abstract geometric sculpture on a plate.",
      units: "mm",
      family: "freeform",
      assumptions: [],
      openQuestions: [],
      parts: [
        {
          id: "base",
          libraryKey: "plate",
          sku: null,
          label: "Base Plate",
          role: "structure",
          generic: true,
          size: [100, 10, 100],
          position: [0, 5, 0],
          rotation: [0, 0, 0],
          notes: "",
        },
      ],
      connections: [],
      animations: [],
      shapes: [],
    };
    const r1 = enhanceDesignSpec(customSpec);
    expect(r1.additions.map((a) => a.kind)).toEqual(["structural_brace"]);
    expect(detectDisallowedCarExtrasInShapes(r1.spec.shapes ?? [], "freeform")).toEqual([]);

    const r2 = enhanceDesignSpec(r1.spec);
    expect(r2.changed).toBe(false);
    expect(r2.noFurtherImprovements).toBe(true);
  });
});
