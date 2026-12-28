import { describe, expect, it } from "vitest";
import { buildBriefFromIdea } from "@/lib/studio/brief";
import { buildSpecFromVariant } from "@/lib/studio/variants";
import { executeEnhanceChecklist } from "@/lib/studio/enhance";
import { buildCheckedNetlist } from "@/lib/studio/electronics";
import { detectDisallowedCarExtrasInShapes } from "@/lib/studio/variants/extras";

const REQUESTS: Array<{
  idea: string;
  req: string;
  expectDone?: RegExp;
  expectNotPossible?: RegExp;
  expectClarify?: boolean;
}> = [
  // ---- Car (10 requests: multi-part, Hinglish, typos, impossible) ----
  { idea: "RC car", req: "matte black, wider body, bigger rear wing, remove the roof scoop", expectDone: /matte black/i, expectNotPossible: /roof scoop/i },
  { idea: "RC car", req: "red", expectDone: /Done: red/i },
  { idea: "RC car", req: "wider by 12 mm", expectDone: /wider by/i },
  { idea: "RC car", req: "longer body", expectDone: /longer by/i },
  { idea: "RC car", req: "bigger wheels", expectDone: /resized 4 wheels/i },
  { idea: "RC car", req: "lower ride height", expectDone: /ride height/i },
  { idea: "RC car", req: "add roof scoop", expectDone: /Roof Air Scoop/i },
  { idea: "RC car", req: "laal rang karo, bada spoiler", expectDone: /Done: red/i },
  { idea: "RC car", req: "mat blak, widr body, biggr wing", expectDone: /matte black/i },
  { idea: "RC car", req: "wings that make it fly", expectNotPossible: /Not possible.*ground vehicle/i },

  // ---- Drone (7 requests) ----
  { idea: "quadcopter drone", req: "add prop guards, landing skids", expectDone: /Propeller Guard/i },
  { idea: "quadcopter drone", req: "add camera mount", expectDone: /Camera Pod/i },
  { idea: "quadcopter drone", req: "add LED light bar", expectDone: /LED Light Strip/i },
  { idea: "quadcopter drone", req: "blue, add telemetry antenna", expectDone: /Done: blue/i },
  { idea: "quadcopter drone", req: "add spoiler", expectNotPossible: /does not belong on a drone/i },
  { idea: "quadcopter drone", req: "add side skirts", expectNotPossible: /does not belong on a drone/i },
  { idea: "quadcopter drone", req: "nuclear reactor battery", expectNotPossible: /Not possible/i },

  // ---- Tank (8 requests) ----
  { idea: "modern battle tank", req: "matte black, add reactive armor", expectDone: /Reactive Armor/i },
  { idea: "modern battle tank", req: "add smoke launchers, commander cupola", expectDone: /Smoke Launchers/i },
  { idea: "modern battle tank", req: "add armored side skirts, spare tracks", expectDone: /Side Skirts/i },
  { idea: "modern battle tank", req: "add tow hooks, searchlight", expectDone: /Tow Hooks/i },
  { idea: "modern battle tank", req: "longer barrel", expectDone: /resized barrel/i },
  { idea: "modern battle tank", req: "olive green, wider body", expectDone: /olive green/i },
  { idea: "modern battle tank", req: "add rear wing spoiler", expectNotPossible: /does not belong on a tank/i },
  { idea: "modern battle tank", req: "make it fly in sky", expectNotPossible: /Not possible/i },

  // ---- Robot Dog (5 requests including vague clarification!) ----
  { idea: "robot dog", req: "white, add sensor mast", expectDone: /Done: white/i },
  { idea: "robot dog", req: "silver, add light bar", expectDone: /Done: silver/i },
  { idea: "robot dog", req: "add spoiler", expectNotPossible: /does not belong/i },
  { idea: "robot dog", req: "wider body, taller", expectDone: /wider by/i },
  { idea: "robot dog", req: "make it better", expectClarify: true },
];

describe("Part B — Checklist-verified Enhance with AI (30 requests)", () => {
  expect(REQUESTS.length).toBe(30);

  for (const [idx, tc] of REQUESTS.entries()) {
    it(`#${idx + 1} [${tc.idea}] "${tc.req}"`, () => {
      const brief = buildBriefFromIdea(tc.idea);
      const spec = buildSpecFromVariant(brief)!.spec;
      const out = executeEnhanceChecklist(spec, tc.req);

      expect(out.ok).toBe(true);
      if (tc.expectClarify) {
        expect(out.needsClarification).toBe(true);
        expect(out.question?.length).toBeGreaterThan(5);
        expect(out.choices?.length).toBeGreaterThanOrEqual(3);
        return;
      }

      if (tc.expectDone) {
        expect(out.summary, `Expected done match in: ${out.summary}`).toMatch(tc.expectDone);
      }
      if (tc.expectNotPossible) {
        expect(out.summary, `Expected not_possible match in: ${out.summary}`).toMatch(tc.expectNotPossible);
      }

      // Hard safety invariant: zero car extras on non-cars
      const bad = detectDisallowedCarExtrasInShapes(
        out.spec.shapes ?? [],
        out.spec.family ?? "freeform"
      );
      expect(bad).toEqual([]);

      // Electronics netlist stays valid after every change
      const net = buildCheckedNetlist(out.spec);
      expect(net.ok).toBe(true);
    });
  }
});
