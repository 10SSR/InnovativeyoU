import { describe, expect, it } from "vitest";
import {
  buildCatalogueDesign,
  CATALOGUE_200,
  matchIdeaToCatalogue,
  searchCatalogue200,
} from "@/lib/catalogue200";
import { validateDesignSpec } from "@/lib/studio/spec-schema";

function geometryFingerprint(spec: ReturnType<typeof buildCatalogueDesign>["spec"]): string {
  const partsKey = spec.parts.map((p) => `${p.libraryKey}:${p.size.join("x")}:${p.position.join(",")}`).join("|");
  const shapesKey = (spec.shapes ?? []).map((s) => `${s.kind}:${s.colorToken}:${s.size.join("x")}:${s.position.join(",")}`).join("|");
  return `${spec.family}::${partsKey}::${shapesKey}`;
}

describe("Part E — 200-Entry Catalogue Integrity, Uniqueness, Netlists & Alias Search", () => {
  it("contains exactly 200 entries, all draft status with original-concept disclaimer", () => {
    expect(CATALOGUE_200.length).toBe(200);
    const ids = new Set<string>();
    for (const e of CATALOGUE_200) {
      expect(ids.has(e.id), `duplicate id ${e.id}`).toBe(false);
      ids.add(e.id);
      expect(e.status).toBe("draft");
      expect(e.disclaimer).toBe("Original concept. Not affiliated with any brand.");
    }
  });

  it("builds valid DesignSpecs, zero-block netlists, pin-synced code & UNIQUE geometry for ALL 200 entries", () => {
    const fingerprints = new Set<string>();
    const collisions: string[] = [];

    for (const entry of CATALOGUE_200) {
      const built = buildCatalogueDesign(entry);
      const val = validateDesignSpec(built.spec);
      expect(val.ok, `invalid spec for ${entry.id}: ${val.ok ? "" : JSON.stringify(val.errors)}`).toBe(true);

      const blockIssues = built.netlist.issues.filter((i) => i.severity === "block");
      expect(blockIssues, `netlist block error on ${entry.id}: ${JSON.stringify(blockIssues)}`).toEqual([]);
      expect(built.netlist.ok).toBe(true);
      expect(built.netlist.wires.length).toBeGreaterThanOrEqual(2);

      // Every pin in netlist.pinMap appears in generated code (except FC CLI configs)
      if (entry.controller !== "flight_controller_board") {
        for (const pin of Object.values(built.netlist.pinMap)) {
          expect(built.code, `${entry.id} code missing pin ${pin}`).toContain(pin);
        }
      }
      expect(built.codeCompileStatus).toBe("not_compile_checked");

      const fp = geometryFingerprint(built.spec);
      if (fingerprints.has(fp)) {
        collisions.push(entry.id);
      }
      fingerprints.add(fp);
    }

    expect(collisions, `identical geometry collisions: ${collisions.join(", ")}`).toEqual([]);
    expect(fingerprints.size).toBe(200);
  });

  it("matches exact aliases and misspellings for 40+ sampled designs", () => {
    const queries: Array<[string, string]> = [
      ["Bugatti Veyron", "hyp-01"],
      ["bugati veyrn", "hyp-01"],
      ["Koenigsegg Jesko", "hyp-05"],
      ["koenigseg jsko", "hyp-05"],
      ["McLaren P1", "hyp-12"],
      ["mclarn p1", "hyp-12"],
      ["Audi R8", "sup-01"],
      ["Lamborghini Countach", "sup-02"],
      ["lamborgini countch", "sup-02"],
      ["Ferrari F40", "sup-08"],
      ["ferari f40", "sup-08"],
      ["Porsche 911 GT3 RS", "sup-17"],
      ["Ford Mustang 1967 Fastback", "mus-01"],
      ["mustng 67", "mus-01"],
      ["Dodge Challenger", "mus-07"],
      ["dodge chalenger", "mus-07"],
      ["Nissan Skyline R34", "spt-02"],
      ["skylin r34", "spt-02"],
      ["Toyota Supra A80", "spt-05"],
      ["Jeep Wrangler", "spc-01"],
      ["Mahindra Thar", "spc-06"],
      ["batmobile", "spc-11"],
      ["f1 car", "spc-12"],
      ["Cinewhoop ducted drone", "drn-08"],
      ["Tiny whoop", "drn-09"],
      ["Hexacopter", "drn-14"],
      ["Octocopter", "drn-15"],
      ["Modern main battle tank", "trk-01"],
      ["Bomb-disposal robot", "trk-09"],
      ["Robotic dog (8 servo)", "leg-01"],
      ["Hexapod basic", "leg-05"],
      ["Otto-style dancing biped", "leg-11"],
      ["Bionic hand (5 fingers)", "arm-07"],
      ["bionc hand", "arm-07"],
      ["SCARA arm", "arm-04"],
      ["Line follower", "rov-01"],
      ["Self-balancing robot", "rov-11"],
      ["Mars rocker-bogie rover", "rov-15"],
      ["CanSat payload", "air-10"],
      ["Underwater ROV", "mar-06"],
      ["Weather station", "dev-01"],
      ["Smart dustbin", "dev-05"],
      ["Desk companion robot with OLED face", "dev-14"],
    ];

    for (const [q, expectedId] of queries) {
      const top = searchCatalogue200(q, 3);
      expect(top.length, `no hit for "${q}"`).toBeGreaterThan(0);
      expect(
        top.some((h) => h.entry.id === expectedId),
        `query "${q}" expected ${expectedId}, got ${top.map((h) => h.entry.id).join(", ")}`
      ).toBe(true);
    }

    // Partial match check ("red Mustang with 6 wheels")
    const pm = matchIdeaToCatalogue("red Mustang with 6 wheels");
    expect(pm.kind).toBe("partial");
    expect(pm.entry?.family).toBe("car_muscle");
  });
});
