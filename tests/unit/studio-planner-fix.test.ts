import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  ANIMATION_KINDS,
  AXES,
  CONNECTION_TYPES,
  CONNECTION_TYPE_META,
  PART_ROLES,
  getDesignSpecJsonSchema,
  getPlannerResponseJsonSchema,
  validateDesignSpec,
} from "@/lib/studio/spec-schema";
import {
  CONNECTION_TYPE_ALIASES,
  PART_ROLE_ALIASES,
  normalizeConnectionType,
  normalizePartRole,
  normalizeSpec,
  tryPartialSalvage,
} from "@/lib/studio/spec-normalizer";
import {
  MAX_PLANNER_REPAIR_ATTEMPTS,
  PlannerNeedsMoreInfoError,
  PlannerValidationError,
  runPlannerAI,
} from "@/lib/studio/planner";
import { getLibraryKeySet } from "@/lib/studio/parts";
import { buildPartObject3D } from "@/lib/studio/parts/factories-3d";
import { renderDesignSpecToSvg } from "@/lib/studio/drawing-svg";
import type { StudioUsageRow } from "@/lib/studio/storage";

/**
 * Recorded fixture mimicking the real bug: "F1 STYLED RC CAR" where the Planner
 * emitted non-canonical connection types on entries 3 and 4 (and a couple aliases).
 */
const F1_BUG_FIXTURE = {
  specVersion: 1,
  title: "F1-Styled RC Car",
  summary: "Formula 1 inspired RC car with narrow chassis, front and rear wings, four wheels, and electronics.",
  units: "mm",
  assumptions: ["Scaled to a 1:18 desk-top concept size"],
  openQuestions: ["Should steering use a front servo rack?"],
  parts: [
    {
      id: "p1",
      libraryKey: "chassis_plate",
      sku: null,
      label: "Main narrow chassis",
      role: "chassis",
      size: ["220", "4", "72"],
      position: [0, 18, 0],
      rotation: [0, 0, 0],
      notes: "Long narrow floor plate",
    },
    {
      id: "p2",
      libraryKey: "wing_plate",
      sku: null,
      label: "Front wing",
      role: "aero",
      generic: true,
      size: [140, 4, 34],
      position: [118, 12, 0],
      rotation: [0, 0, 0],
      notes: "Low front downforce wing",
    },
    {
      id: "p3",
      libraryKey: "wing_plate",
      sku: null,
      label: "Rear wing",
      role: "wing",
      generic: true,
      size: [110, 4, 28],
      position: [-110, 56, 0],
      rotation: [0, 0, 0],
      notes: "Elevated rear wing",
    },
    {
      id: "p4",
      libraryKey: "shell_body",
      sku: null,
      label: "F1 body shell",
      role: "body",
      generic: true,
      size: [210, 38, 66],
      position: [0, 38, 0],
      rotation: [0, 0, 0],
      notes: "Extruded nose/cockpit profile",
    },
    {
      id: "p5",
      libraryKey: "axle",
      sku: null,
      label: "Rear drive axle",
      role: "structure",
      generic: true,
      size: [108, 6, 6],
      position: [-72, 22, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "p6",
      libraryKey: "wheel",
      sku: null,
      label: "Rear left wheel",
      role: "wheel",
      size: [24, 48, 48],
      position: [-72, 24, -46],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "p7",
      libraryKey: "wheel",
      sku: null,
      label: "Rear right wheel",
      role: "wheel",
      size: [24, 48, 48],
      position: [-72, 24, 46],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "p8",
      libraryKey: "n20_motor",
      sku: null,
      label: "Drive motor",
      role: "motor",
      size: [34, 12, 12],
      position: [-50, 26, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "p9",
      libraryKey: "holder_18650",
      sku: null,
      label: "Battery holder",
      role: "battery",
      size: [76, 21, 22],
      position: [-10, 28, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "p10",
      libraryKey: "esp32_devkit",
      sku: null,
      label: "RC receiver board",
      role: "receiver",
      size: [52, 12, 28],
      position: [45, 26, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
  ],
  connections: [
    { from: "p2", to: "p1", type: "mount", note: "Front wing struts" },
    { from: "p3", to: "p1", type: "fastened", note: "Rear wing pylon" },
    { from: "p4", to: "p1", type: "clipped", note: "Removable shell" },
    // Entries 3 and 4: exact bug scenario (non-listed types)
    { from: "p5", to: "p1", type: "bolted", note: "Rear axle clamps" },
    { from: "p8", to: "p10", type: "soldered", note: "Motor leads" },
    { from: "p9", to: "p10", type: "jumper", note: "Power lead" },
    { from: "p6", to: "p5", type: "friction", note: "Hub press" },
    { from: "p7", to: "p5", type: "magnetic-lock", note: "Quick swap" },
  ],
  animations: [
    { id: "a1", label: "Spin rear wheels", targets: ["p6", "p7"], kind: "spin", axis: "Z", speed: "1.5" },
  ],
};

function makeFakeUsageLogger() {
  const rows: Array<Omit<StudioUsageRow, "day" | "createdAt">> = [];
  const log = async (entry: Omit<StudioUsageRow, "day" | "createdAt">) => {
    rows.push(entry);
  };
  return { rows, log };
}

describe("Studio Planner Fix: structured output, normalization, repair & salvage", () => {
  it("generates Gemini-compatible JSON schema from shared Zod enums", () => {
    const specSchema = getDesignSpecJsonSchema() as Record<string, unknown>;
    expect(specSchema).not.toHaveProperty("$schema");

    const envSchema = getPlannerResponseJsonSchema() as {
      properties?: {
        spec?: {
          anyOf?: Array<{
            type?: string;
            properties?: {
              parts?: { items?: { properties?: { role?: { enum?: string[] } } } };
              connections?: { items?: { properties?: { type?: { enum?: string[] } } } };
              animations?: {
                items?: { properties?: { kind?: { enum?: string[] }; axis?: { enum?: string[] } } };
              };
            };
          }>;
        };
      };
    };

    const specBranch = envSchema.properties?.spec?.anyOf?.find((b) => b.type === "object");
    const roleEnum = specBranch?.properties?.parts?.items?.properties?.role?.enum;
    const connEnum = specBranch?.properties?.connections?.items?.properties?.type?.enum;
    const animEnum = specBranch?.properties?.animations?.items?.properties?.kind?.enum;
    const axisEnum = specBranch?.properties?.animations?.items?.properties?.axis?.enum;

    expect(roleEnum).toEqual([...PART_ROLES]);
    expect(connEnum).toEqual([...CONNECTION_TYPES]);
    expect(animEnum).toEqual([...ANIMATION_KINDS]);
    expect(axisEnum).toEqual([...AXES]);

    // Ensure FSM-heavy bounds are stripped so Gemini never rejects with 400 "too many states"
    const serialized = JSON.stringify(envSchema);
    for (const banned of [
      '"$schema"',
      '"minItems"',
      '"maxItems"',
      '"minLength"',
      '"maxLength"',
      '"pattern"',
      '"minimum"',
      '"maximum"',
      '"const"',
    ]) {
      expect(serialized).not.toContain(banned);
    }

    // Every connection type has a label and symbol
    for (const t of CONNECTION_TYPES) {
      expect(CONNECTION_TYPE_META[t].label.length).toBeGreaterThan(0);
      expect(CONNECTION_TYPE_META[t].symbol.length).toBeGreaterThan(0);
    }
  });

  it("normalizes all connection aliases, role aliases, and unknown values safely", () => {
    for (const [alias, expected] of Object.entries(CONNECTION_TYPE_ALIASES)) {
      const res = normalizeConnectionType(alias);
      expect(res.type, `alias "${alias}"`).toBe(expected);
      expect(res.unknownOriginal).toBeNull();
    }
    expect(normalizeConnectionType("  BOLTED  ").type).toBe("bolt");
    expect(normalizeConnectionType("Soldered").type).toBe("solder");
    expect(normalizeConnectionType("mount").type).toBe("screw");
    expect(normalizeConnectionType("adhesive").type).toBe("glue");
    expect(normalizeConnectionType("jumper").type).toBe("wire");
    expect(normalizeConnectionType("clipped").type).toBe("clip");
    expect(normalizeConnectionType("friction").type).toBe("press-fit");
    expect(normalizeConnectionType("velcro").type).toBe("tape");
    expect(normalizeConnectionType("weld").type).toBe("solder");

    const unknownConn = normalizeConnectionType("magic-rivet");
    expect(unknownConn.type).toBe("other");
    expect(unknownConn.unknownOriginal).toBe("magic-rivet");

    for (const [alias, expected] of Object.entries(PART_ROLE_ALIASES)) {
      expect(normalizePartRole(alias).role, `role "${alias}"`).toBe(expected);
    }
    expect(normalizePartRole("flux-capacitor").role).toBe("other");
  });

  it("normalizes missing optional arrays, numeric strings, cm unit slips, long titles, and duplicate IDs", () => {
    const raw = {
      specVersion: "1",
      title: "A".repeat(150),
      summary: "Test summary",
      units: "cm",
      parts: [
        {
          id: "p1",
          libraryKey: "box",
          label: "First box",
          role: "chassis",
          size: ["10", "5", "4"],
          position: ["0", "2", "0"],
        },
        {
          id: "p1",
          libraryKey: "plate",
          label: "Duplicate id plate",
          role: "unknown-role",
          size: [12, 1, 8],
          position: [0, 0, 0],
        },
      ],
    };

    const { spec, normalizationLog } = normalizeSpec(raw);
    const validated = validateDesignSpec(spec, getLibraryKeySet());
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    expect(validated.spec.title.length).toBe(120);
    expect(validated.spec.units).toBe("mm");
    expect(validated.spec.parts[0]!.size).toEqual([100, 50, 40]);
    expect(validated.spec.parts[1]!.id).toBe("p1_2");
    expect(validated.spec.parts[1]!.role).toBe("other");
    expect(validated.spec.connections).toEqual([]);
    expect(validated.spec.animations).toEqual([]);
    expect(validated.spec.assumptions).toEqual([]);
    expect(normalizationLog.length).toBeGreaterThanOrEqual(6);
  });

  it("turns the exact F1 bug fixture into a valid spec with 0 repair calls", async () => {
    const ledger = makeFakeUsageLogger();
    const generate = vi.fn(async () => ({
      text: JSON.stringify({ needsMoreInfo: false, reason: "", questions: [], spec: F1_BUG_FIXTURE }),
      usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 650, totalTokenCount: 1550 },
    }));

    const result = await runPlannerAI({
      idea: "F1 STYLED RC CAR",
      uid: "test-user",
      _generateOverride: generate,
      _logUsageOverride: ledger.log,
      _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
    });

    expect(generate).toHaveBeenCalledTimes(1);
    expect(result.attempts).toBe(1);
    expect(result.repairAttempts).toBe(0);
    expect(result.salvaged).toBe(false);
    expect(result.spec.connections[3]!.type).toBe("bolt");
    expect(result.spec.connections[4]!.type).toBe("solder");
    expect(result.spec.connections[7]!.type).toBe("other");
    expect(result.spec.connections[7]!.note).toContain("magnetic-lock");
    expect(result.normalizationLog.length).toBeGreaterThan(0);

    // Ensure no part carries an explicit `undefined` value (Firestore rejects `undefined`)
    for (const part of result.spec.parts) {
      for (const [k, v] of Object.entries(part)) {
        expect(v, `part ${part.id}.${k} must not be undefined`).not.toBeUndefined();
      }
    }

    // Ledger recorded 1 real planner call with real token counts
    expect(ledger.rows).toHaveLength(1);
    expect(ledger.rows[0]!.stage).toBe("planner");
    expect(ledger.rows[0]!.outcome).toBe("ok");
    expect(ledger.rows[0]!.totalTokens).toBe(1550);

    // SVG rendering includes connection legend symbols
    const svg = renderDesignSpecToSvg(result.spec);
    expect(svg).toContain("CONNECTIONS:");
    expect(svg).toContain("Bolt / nut");
    expect(svg).toContain("Solder");
  });

  it("repairs an un-normalizable spec on attempt 1 and logs planner + planner-repair", async () => {
    const ledger = makeFakeUsageLogger();
    const badSpec = {
      ...F1_BUG_FIXTURE,
      parts: [{ ...F1_BUG_FIXTURE.parts[0]!, size: [-10, 4, 72] }],
      connections: [],
      animations: [],
    };
    const fixedSpec = {
      ...F1_BUG_FIXTURE,
      parts: [{ ...F1_BUG_FIXTURE.parts[0]!, size: [220, 4, 72] }],
      connections: [],
      animations: [],
    };

    const generate = vi
      .fn()
      .mockResolvedValueOnce({
        text: JSON.stringify({ needsMoreInfo: false, spec: badSpec }),
        usageMetadata: { promptTokenCount: 800, candidatesTokenCount: 400, totalTokenCount: 1200 },
      })
      .mockResolvedValueOnce({
        text: JSON.stringify({ needsMoreInfo: false, spec: fixedSpec }),
        usageMetadata: { promptTokenCount: 1100, candidatesTokenCount: 450, totalTokenCount: 1550 },
      });

    const result = await runPlannerAI({
      idea: "F1 car",
      uid: "test-user",
      _generateOverride: generate,
      _logUsageOverride: ledger.log,
      _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
    });

    expect(generate).toHaveBeenCalledTimes(2);
    expect(result.attempts).toBe(2);
    expect(result.repairAttempts).toBe(1);
    expect(result.usage.totalTokens).toBe(2750);
    expect(ledger.rows.map((r) => r.stage)).toEqual(["planner", "planner-repair"]);
    expect(ledger.rows[0]!.outcome).toBe("validation_failed");
    expect(ledger.rows[1]!.outcome).toBe("ok");
  });

  it("stops after max 2 repairs and throws friendly PlannerValidationError (no raw Zod text)", async () => {
    const ledger = makeFakeUsageLogger();
    const persistentlyBad = {
      ...F1_BUG_FIXTURE,
      parts: [{ ...F1_BUG_FIXTURE.parts[0]!, size: [-5, 4, 72] }],
      connections: [],
      animations: [],
    };

    const generate = vi.fn(async () => ({
      text: JSON.stringify({ needsMoreInfo: false, spec: persistentlyBad }),
      usageMetadata: { promptTokenCount: 700, candidatesTokenCount: 300, totalTokenCount: 1000 },
    }));

    await expect(
      runPlannerAI({
        idea: "Broken test idea",
        uid: "test-user",
        _generateOverride: generate,
        _logUsageOverride: ledger.log,
        _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
      })
    ).rejects.toBeInstanceOf(PlannerValidationError);

    expect(generate).toHaveBeenCalledTimes(1 + MAX_PLANNER_REPAIR_ATTEMPTS);
    expect(ledger.rows).toHaveLength(3);
    expect(ledger.rows.map((r) => r.stage)).toEqual([
      "planner",
      "planner-repair",
      "planner-repair",
    ]);

    try {
      await runPlannerAI({
        idea: "Broken test idea",
        uid: "test-user",
        _generateOverride: generate,
        _logUsageOverride: makeFakeUsageLogger().log,
        _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
      });
    } catch (err) {
      expect(err).toBeInstanceOf(PlannerValidationError);
      const pv = err as PlannerValidationError;
      expect(pv.userMessage).not.toMatch(/Zod|Invalid option|expected one of/i);
      expect(pv.technicalDetails).toMatch(/Size must be at least 1 mm/i);
    }
  });

  it("salvages valid parts when only animations or connections are invalid", () => {
    const specWithBadAnimAndConn = {
      ...F1_BUG_FIXTURE,
      connections: [
        ...F1_BUG_FIXTURE.connections,
        { from: "ghost_part", to: "p1", type: "wire", note: "dangling" },
      ],
      animations: [
        { id: "bad_anim", label: "Broken", targets: ["missing_id"], kind: "rotate", axis: "x", speed: 1 },
      ],
    };

    const salvaged = tryPartialSalvage(specWithBadAnimAndConn, getLibraryKeySet());
    expect(salvaged.ok).toBe(true);
    if (!salvaged.ok) return;

    expect(salvaged.spec.parts).toHaveLength(F1_BUG_FIXTURE.parts.length);
    expect(salvaged.spec.animations).toHaveLength(0);
    expect(salvaged.spec.connections.some((c) => c.from === "ghost_part")).toBe(false);
    expect(salvaged.spec.assumptions.some((a) => /Dropped 1 invalid connection/i.test(a))).toBe(true);
    expect(salvaged.spec.assumptions.some((a) => /Dropped 1 invalid animation/i.test(a))).toBe(true);
  });

  it("returns structured needsMoreInfo for vague/gibberish ideas", async () => {
    const ledger = makeFakeUsageLogger();
    const generate = vi.fn(async () => ({
      text: JSON.stringify({
        needsMoreInfo: true,
        reason: "I need a bit more detail to design a buildable hardware concept.",
        questions: [
          "What should it do (drive, sense, light up)?",
          "How big should it be?",
          "Do you want wheels or a stationary base?",
        ],
        spec: null,
      }),
      usageMetadata: { promptTokenCount: 500, candidatesTokenCount: 80, totalTokenCount: 580 },
    }));

    try {
      await runPlannerAI({
        idea: "asdf",
        uid: "test-user",
        _generateOverride: generate,
        _logUsageOverride: ledger.log,
      });
      expect.fail("Should have thrown PlannerNeedsMoreInfoError");
    } catch (err) {
      expect(err).toBeInstanceOf(PlannerNeedsMoreInfoError);
      const info = err as PlannerNeedsMoreInfoError;
      expect(info.questions.length).toBeGreaterThanOrEqual(2);
      expect(info.questions.length).toBeLessThanOrEqual(3);
    }
    expect(generate).toHaveBeenCalledTimes(1);
    expect(ledger.rows[0]!.errorCode).toBe("needs_more_info");
  });

  it("still rejects truly invalid specs (negative size, missing id, > 60 parts, unknown libraryKey)", () => {
    const knownKeys = getLibraryKeySet();
    const base = F1_BUG_FIXTURE;
    const baseNorm = normalizeSpec(base).spec as Record<string, unknown>;
    const validParts = (baseNorm.parts as Array<Record<string, unknown>>);

    // Negative size
    expect(
      validateDesignSpec({ ...baseNorm, parts: [{ ...validParts[0]!, size: [-5, 4, 50] }] }, knownKeys).ok
    ).toBe(false);

    // Missing id
    const missingId = { ...validParts[0]! };
    delete missingId.id;
    expect(validateDesignSpec({ ...baseNorm, parts: [missingId] }, knownKeys).ok).toBe(false);

    // > 60 parts
    expect(
      validateDesignSpec(
        {
          ...baseNorm,
          connections: [],
          animations: [],
          parts: Array.from({ length: 61 }, (_, i) => ({ ...validParts[0]!, id: `p${i + 1}` })),
        },
        knownKeys
      ).ok
    ).toBe(false);

    // Unknown libraryKey
    expect(
      validateDesignSpec(
        { ...baseNorm, parts: [{ ...validParts[0]!, libraryKey: "not_a_real_part" }] },
        knownKeys
      ).ok
    ).toBe(false);
  });

  it("builds 3D geometry cleanly for new generic F1 parts (wing_plate, axle, shell_body)", () => {
    const keys = getLibraryKeySet();
    expect(keys.has("wing_plate")).toBe(true);
    expect(keys.has("axle")).toBe(true);
    expect(keys.has("shell_body")).toBe(true);

    const wing = buildPartObject3D("wing_plate", { size: [140, 4, 34] });
    const axle = buildPartObject3D("axle", { size: [110, 6, 6] });
    const shell = buildPartObject3D("shell_body", { size: [210, 38, 66] });

    expect(wing.children.length).toBeGreaterThan(0);
    expect(axle.children.length).toBeGreaterThan(0);
    expect(shell.children.length).toBeGreaterThan(0);
  });
});
