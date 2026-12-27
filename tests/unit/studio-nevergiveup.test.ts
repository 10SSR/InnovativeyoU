import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import {
  buildGenericConceptSpec,
  detectArchetypeFromIdea,
  generateArchetypeSpec,
  listArchetypes,
} from "@/lib/studio/archetypes";
import { getLibraryKeySet } from "@/lib/studio/parts";
import {
  extractJsonObjectWithRepair,
  repairTruncatedJson,
} from "@/lib/studio/gemini-utils";
import { classifyIdeaClarity, isBrandStyleIdea } from "@/lib/studio/idea-classifier";
import { salvageSpecItems } from "@/lib/studio/spec-normalizer";
import {
  PlannerNeedsMoreInfoError,
  runPlannerAI,
  type PlannerGenerateFn,
} from "@/lib/studio/planner";
import {
  getPlannerResponseJsonSchema,
  getSimplifiedPlannerResponseJsonSchema,
  validateDesignSpec,
} from "@/lib/studio/spec-schema";
import { getRecentPlannerTraces } from "@/lib/studio/planner-traces";
import type { StudioUsageRow } from "@/lib/studio/storage";

const TEN_IDEAS = [
  "F1 styled RC car",
  "Dodge Challenger RC car",
  "quadcopter drone with ESP32",
  "obstacle-avoiding robot car",
  "robot arm with 3 servos",
  "smart plant watering system",
  "hexapod walker",
  "self-balancing robot",
  "weather station with ESP32 and OLED",
  "line follower with PID",
];

const SOAK_IDEAS = [
  // 10 core ideas
  ...TEN_IDEAS,
  // 5 deliberately vague
  "robot helper",
  "desk gadget",
  "smart box",
  "moving toy",
  "sensor thing",
  // 5 very complex
  "autonomous 6-legged hexapod rover with LiDAR, stereo cameras, robotic gripper arm, solar panel, OLED telemetry, GPS, and ESP32 controller",
  "multi-deck warehouse AGV robot with 4 wheels, dual ultrasonic sensors, IMU, motor drivers, battery pack, buzzer, LED strip, and servo lift",
  "indoor hydroponic smart garden tower 400x300mm with soil moisture sensor, water pump, relay module, temp humidity sensor, OLED screen, and solar charger",
  "long-range FPV mapping quadcopter with GPS, camera, VTX, antenna, buzzer, LED strip, 4S LiPo, and flight controller stack",
  "dual-arm sorting robot workstation with pan-tilt camera, 4 servos, conveyor motor, OLED display, and Arduino Uno",
  // 5 with typos / short / mixed case
  "quadcoptor dron esp32",
  "self balncing robt",
  "line folower pid bot",
  "F1 RC CAR",
  "ardunio obstacke avoiding car",
  // 7 brand-style / varied
  "Audi R8 styled RC car",
  "Batmobile RC car",
  "Tesla Cybertruck mini RC",
  "pan-tilt security camera rig",
  "portable air quality monitor with ESP32 and OLED",
  "automated cat feeder with servo and ultrasonic sensor",
  "solar powered garden lamp with switch",
];

function makeUsageLogger() {
  const rows: Array<Omit<StudioUsageRow, "day" | "createdAt">> = [];
  const log = async (entry: Omit<StudioUsageRow, "day" | "createdAt">) => {
    rows.push(entry);
  };
  return { rows, log };
}

function makeGoodSpec(title: string) {
  return {
    specVersion: 1,
    title,
    summary: `Concept design for ${title}.`,
    units: "mm",
    assumptions: ["Concept model. Sizes are approximate."],
    openQuestions: ["Want to add an enclosure?"],
    parts: [
      {
        id: "p1",
        libraryKey: "chassis_plate",
        sku: null,
        label: "Base chassis",
        role: "structure",
        generic: true,
        size: [180, 4, 110],
        position: [0, 12, 0],
        rotation: [0, 0, 0],
        notes: "",
      },
      {
        id: "p2",
        libraryKey: "esp32_devkit",
        sku: null,
        label: "ESP32 board",
        role: "controller",
        size: [52, 12, 28],
        position: [0, 20, 0],
        rotation: [0, 0, 0],
        notes: "",
      },
      {
        id: "p3",
        libraryKey: "holder_18650",
        sku: null,
        label: "Battery pack",
        role: "power",
        size: [76, 21, 22],
        position: [0, 24, 34],
        rotation: [0, 0, 0],
        notes: "",
      },
    ],
    connections: [
      { from: "p2", to: "p1", type: "screw", note: "Standoffs" },
      { from: "p3", to: "p2", type: "wire", note: "Power" },
    ],
    animations: [],
  };
}

describe("Concept Studio Never-Give-Up Ladder", () => {
  const knownKeys = getLibraryKeySet();

  it("all archetypes (including self_balancing) generate valid specs with approximate label", () => {
    const archetypes = listArchetypes();
    expect(archetypes.map((a) => a.id)).toContain("self_balancing");
    for (const arch of archetypes) {
      const out = generateArchetypeSpec(arch.id);
      const checked = validateDesignSpec(out.spec, knownKeys);
      expect(checked.ok, `archetype ${arch.id} invalid`).toBe(true);
      expect(out.spec.parts.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("dynamic enum JSON schemas include libraryKey enums and remain Gemini FSM-safe", () => {
    const keys = Array.from(knownKeys);
    const fullSchema = getPlannerResponseJsonSchema(keys);
    const simpleSchema = getSimplifiedPlannerResponseJsonSchema(keys);

    const fullStr = JSON.stringify(fullSchema);
    const simpleStr = JSON.stringify(simpleSchema);
    expect(fullStr).toContain('"esp32_devkit"');
    expect(fullStr).toContain('"frame_x_quad"');
    expect(simpleStr).toContain('"esp32_devkit"');
    expect(simpleStr).not.toContain('"animations"');
    for (const banned of ['"minLength"', '"maxLength"', '"minItems"', '"maxItems"', '"pattern"']) {
      expect(fullStr).not.toContain(banned);
      expect(simpleStr).not.toContain(banned);
    }
  });

  it("1. exact failing F1 idea returns a valid spec and never throws simplify prompt", async () => {
    const ledger = makeUsageLogger();
    const failingAi: PlannerGenerateFn = vi.fn(async () => {
      throw new Error("Simulated upstream failure");
    });

    const res = await runPlannerAI({
      idea: "F1 STYLED RC CAR",
      uid: "u1",
      _generateOverride: failingAi,
      _logUsageOverride: ledger.log,
      _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
      _skipCapCheck: true,
    });

    expect(validateDesignSpec(res.spec, knownKeys).ok).toBe(true);
    expect(res.ladderStep).toBe("archetype_fallback");
    expect(res.fallbackUsed).toBe(true);
    expect(res.spec.summary).toContain("F1 STYLED RC CAR");
    expect(res.spec.assumptions.length).toBeGreaterThan(0);
    expect(res.referenceId).toMatch(/^REF-/);
  });

  it("2. all 10 listed ideas produce valid specs even with all AI calls failing", async () => {
    const rows: Array<{ idea: string; archetype: string; step: string; parts: number }> = [];
    const failingAi: PlannerGenerateFn = vi.fn(async () => {
      throw new Error("Offline AI");
    });

    for (const idea of TEN_IDEAS) {
      const res = await runPlannerAI({
        idea,
        uid: "u-ten",
        _generateOverride: failingAi,
        _logUsageOverride: makeUsageLogger().log,
        _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
        _skipCapCheck: true,
      });
      const valid = validateDesignSpec(res.spec, knownKeys);
      expect(valid.ok, `idea "${idea}" failed validation`).toBe(true);
      expect(res.spec.parts.length).toBeGreaterThanOrEqual(3);
      rows.push({
        idea,
        archetype: res.archetypeId,
        step: res.ladderStep,
        parts: res.spec.parts.length,
      });
    }

    console.log("TEN_IDEAS_FALLBACK_MATRIX:", JSON.stringify(rows, null, 2));
    // Verify dedicated rich archetypes matched instead of generic fallback
    const plant = rows.find((r) => r.idea.includes("plant watering"));
    expect(plant?.archetype).toBe("plant_watering");
    expect(plant?.step).toBe("archetype_fallback");
    expect((plant?.parts ?? 0)).toBeGreaterThanOrEqual(10);

    const weather = rows.find((r) => r.idea.includes("weather station"));
    expect(weather?.archetype).toBe("weather_station");
    expect(weather?.step).toBe("archetype_fallback");
    expect((weather?.parts ?? 0)).toBeGreaterThanOrEqual(10);

    const obstacle = rows.find((r) => r.idea.includes("obstacle-avoiding"));
    expect(obstacle?.archetype).toBe("rover_4wd");
  });

  it("car wheels spin cleanly in place around world Z axle without flipping", async () => {
    const THREE = await import("three");
    const rc = generateArchetypeSpec("rc_car");
    const wheel = rc.spec.parts.find((p) => p.id === "wheel_fl")!;
    expect(wheel.rotation).toEqual([0, 90, 0]);
    const spinAnim = rc.spec.animations.find((a) => a.targets.includes("wheel_fl"))!;
    expect(spinAnim.axis).toBe("z");

    const baseQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        THREE.MathUtils.degToRad(wheel.rotation[0]),
        THREE.MathUtils.degToRad(wheel.rotation[1]),
        THREE.MathUtils.degToRad(wheel.rotation[2])
      )
    );
    const worldZ = new THREE.Vector3(0, 0, 1);
    const localAxle = new THREE.Vector3(1, 0, 0); // wheel cylinder axle is along local X
    for (const deg of [0, 45, 90, 180, 270]) {
      const q = new THREE.Quaternion()
        .setFromAxisAngle(worldZ, THREE.MathUtils.degToRad(deg))
        .multiply(baseQuat);
      const worldAxle = localAxle.clone().applyQuaternion(q);
      // Axle must stay locked along world Z (0, 0, ±1) — zero vertical/lateral flip!
      expect(Math.abs(worldAxle.x)).toBeLessThan(1e-6);
      expect(Math.abs(worldAxle.y)).toBeLessThan(1e-6);
      expect(Math.abs(Math.abs(worldAxle.z) - 1)).toBeLessThan(1e-6);
    }
  });

  it("3. falls through ladder for garbage, wrong enums, 40+ parts, and unknown library keys", async () => {
    // Garbage -> falls all the way to archetype fallback
    const garbageAi: PlannerGenerateFn = vi.fn(async () => ({
      text: "not json at all {{{ !!!",
      usageMetadata: { promptTokenCount: 300, candidatesTokenCount: 20, totalTokenCount: 320 },
    }));
    const garbageRes = await runPlannerAI({
      idea: "quadcopter drone with ESP32",
      uid: "u-g",
      _generateOverride: garbageAi,
      _logUsageOverride: makeUsageLogger().log,
      _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
      _skipCapCheck: true,
    });
    expect(validateDesignSpec(garbageRes.spec, knownKeys).ok).toBe(true);
    expect(garbageRes.ladderStep).toBe("archetype_fallback");
    expect(garbageRes.fallbackUsed).toBe(true);

    // 70 parts + unknown library keys + out-of-range size -> salvaged cleanly!
    const hugeSpec = {
      ...makeGoodSpec("Mega Robot"),
      parts: Array.from({ length: 70 }, (_, i) => ({
        id: i === 0 ? "p1" : `p${i + 1}`,
        libraryKey: i === 2 ? "flux_capacitor_v9" : "box",
        sku: null,
        label: i === 2 ? "Flux Capacitor" : `Part ${i + 1}`,
        role: i === 0 ? "structure" : i === 1 ? "controller" : i > 50 ? "fastener" : "other",
        size: i === 3 ? [0.1, 5000, -5] : [20, 20, 20],
        position: [i * 10, 10, 0],
        rotation: [0, 0, 0],
        notes: "",
      })),
      connections: [],
      animations: [],
    };
    const salvaged = salvageSpecItems(hugeSpec, knownKeys, { maxParts: 60 });
    expect(salvaged.ok).toBe(true);
    if (!salvaged.ok) return;
    expect(salvaged.spec.parts.length).toBe(60);
    expect(salvaged.salvageNotes.some((n) => /dropped 10/i.test(n))).toBe(true);
    expect(salvaged.salvageNotes.some((n) => /flux_capacitor_v9/i.test(n))).toBe(true);
    expect(salvaged.salvageNotes.some((n) => /Adjusted 1 part size/i.test(n))).toBe(true);
    expect(salvaged.spec.parts.some((p) => p.label === "Flux Capacitor" && p.generic === true)).toBe(true);
  });

  it("4. truncated JSON is repaired and salvaged WITHOUT a new model call", async () => {
    const good = makeGoodSpec("Truncated Drone");
    const fullText = JSON.stringify({ needsMoreInfo: false, spec: good });
    // Chop off the end mid-connection array so closing braces/brackets are missing
    const chopped = fullText.slice(0, fullText.length - 38);

    const repairCheck = repairTruncatedJson(chopped);
    expect(repairCheck.repaired).toBe(true);
    const extracted = extractJsonObjectWithRepair(chopped);
    expect(extracted.repaired).toBe(true);

    const generate = vi.fn(async () => ({
      text: chopped,
      usageMetadata: { promptTokenCount: 500, candidatesTokenCount: 300, totalTokenCount: 800 },
    }));
    const res = await runPlannerAI({
      idea: "Truncated Drone",
      uid: "u-trunc",
      _generateOverride: generate,
      _logUsageOverride: makeUsageLogger().log,
      _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
      _skipCapCheck: true,
    });

    // Crucial: only 1 AI call made — repaired deterministically!
    expect(generate).toHaveBeenCalledTimes(1);
    expect(res.attempts).toBe(1);
    expect(res.salvaged).toBe(true);
    expect(validateDesignSpec(res.spec, knownKeys).ok).toBe(true);
  });

  it("5. Step 3 auto-simplify succeeds when Step 1 & 2 fail validation", async () => {
    const generate: PlannerGenerateFn = vi.fn(async (params) => {
      const promptText = params.contents
        .map((c: string | { inlineData: { data: string; mimeType: string } }) =>
          typeof c === "string" ? c : ""
        )
        .join(" ");
      if (promptText.includes("AUTO-SIMPLIFY")) {
        return {
          text: JSON.stringify({ spec: makeGoodSpec("Simplified Weather Station") }),
          usageMetadata: { promptTokenCount: 350, candidatesTokenCount: 250, totalTokenCount: 600 },
        };
      }
      return {
        text: "{ invalid broken",
        usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 50, totalTokenCount: 450 },
      };
    });

    const res = await runPlannerAI({
      idea: "weather station with ESP32 and OLED",
      uid: "u-simp",
      _generateOverride: generate,
      _logUsageOverride: makeUsageLogger().log,
      _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
      _skipCapCheck: true,
    });

    expect(res.ladderStep).toBe("auto_simplify");
    expect(res.fallbackUsed).toBe(true);
    expect(validateDesignSpec(res.spec, knownKeys).ok).toBe(true);
    expect(res.spec.assumptions.some((a) => /simplified concept layout/i.test(a))).toBe(true);
  });

  it("6. brand-style ideas never block and keep the phrase as subtitle", async () => {
    const brands = ["F1 styled RC car", "Dodge Challenger RC car", "Audi R8", "Batmobile"];
    for (const phrase of brands) {
      expect(isBrandStyleIdea(phrase)).toBe(true);
      expect(classifyIdeaClarity(phrase).kind).toBe("buildable");
      expect(detectArchetypeFromIdea(phrase)).toBe("rc_car");

      const res = await runPlannerAI({
        idea: phrase,
        uid: "u-brand",
        _generateOverride: async () => {
          throw new Error("offline");
        },
        _logUsageOverride: makeUsageLogger().log,
        _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
        _skipCapCheck: true,
      });
      expect(validateDesignSpec(res.spec, knownKeys).ok).toBe(true);
      expect(res.spec.summary.toLowerCase()).toContain(phrase.toLowerCase());
    }
  });

  it("7. nonsense/greeting inputs get friendly conversational reply with 3 tappable examples", async () => {
    for (const bad of ["asdf", "hello", "hi!", "qwerty", "???", "11111"]) {
      expect(classifyIdeaClarity(bad).kind, bad).toBe("conversational");
      const generate = vi.fn();
      try {
        await runPlannerAI({
          idea: bad,
          uid: "u-conv",
          _generateOverride: generate,
          _logUsageOverride: makeUsageLogger().log,
        });
        expect.fail(`Expected conversational reply for "${bad}"`);
      } catch (err) {
        expect(err).toBeInstanceOf(PlannerNeedsMoreInfoError);
        const info = err as PlannerNeedsMoreInfoError;
        expect(info.status).toBe(200);
        expect(info.conversational).toBe(true);
        expect(info.questions).toHaveLength(3);
      }
      // Zero AI calls wasted on greetings / keyboard mash
      expect(generate).not.toHaveBeenCalled();
    }
  });

  it("generic fallback parses numeric dimensions from the idea", () => {
    const spec = buildGenericConceptSpec("Smart plant box 250x160mm with ESP32, OLED, soil sensor, and water pump");
    expect(validateDesignSpec(spec, knownKeys).ok).toBe(true);
    const base = spec.parts.find((p) => p.id === "base");
    expect(base?.size[0]).toBe(250);
    expect(base?.size[2]).toBe(160);
    expect(spec.parts.some((p) => /oled/i.test(p.label))).toBe(true);
    expect(spec.parts.some((p) => /soil/i.test(p.label))).toBe(true);
    expect(spec.parts.some((p) => /pump/i.test(p.label))).toBe(true);
  });

  it("8. soak test across 32 varied ideas prints measured ladder metrics", async () => {
    expect(SOAK_IDEAS.length).toBeGreaterThanOrEqual(30);

    const stepCounts: Record<string, number> = {};
    const latencies: number[] = [];
    let firstAttemptSuccesses = 0;
    let totalAiCalls = 0;
    let totalTokens = 0;

    // Deterministic simulated model mix: 65% clean first attempt, 15% truncated, 10% bad key/repair, 10% hard fail -> fallback
    for (let i = 0; i < SOAK_IDEAS.length; i++) {
      const idea = SOAK_IDEAS[i]!;
      const bucket = i % 20;
      const mockGenerate: PlannerGenerateFn = async () => {
        if (bucket < 13) {
          return {
            text: JSON.stringify({ needsMoreInfo: false, spec: makeGoodSpec(idea.slice(0, 60)) }),
            usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 350, totalTokenCount: 950 },
          };
        }
        if (bucket < 16) {
          const raw = JSON.stringify({ needsMoreInfo: false, spec: makeGoodSpec(idea.slice(0, 60)) });
          return {
            text: raw.slice(0, raw.length - 30),
            usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 320, totalTokenCount: 920 },
          };
        }
        if (bucket < 18) {
          return {
            text: JSON.stringify({
              needsMoreInfo: false,
              spec: {
                ...makeGoodSpec(idea.slice(0, 60)),
                parts: [
                  ...makeGoodSpec(idea.slice(0, 60)).parts,
                  {
                    id: "bad1",
                    libraryKey: "custom_sensor_xyz",
                    sku: null,
                    label: "Custom Sensor",
                    role: "sensor",
                    size: [20, 10, 15],
                    position: [40, 18, 0],
                    rotation: [0, 0, 0],
                    notes: "",
                  },
                ],
              },
            }),
            usageMetadata: { promptTokenCount: 620, candidatesTokenCount: 380, totalTokenCount: 1000 },
          };
        }
        throw new Error("Simulated model outage");
      };

      const start = performance.now();
      const res = await runPlannerAI({
        idea,
        uid: "u-soak",
        _generateOverride: mockGenerate,
        _logUsageOverride: makeUsageLogger().log,
        _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
        _skipCapCheck: true,
      });
      latencies.push(performance.now() - start);

      expect(validateDesignSpec(res.spec, knownKeys).ok, `soak idea "${idea}" invalid`).toBe(true);
      stepCounts[res.ladderStep] = (stepCounts[res.ladderStep] ?? 0) + 1;
      if (res.attempts === 1 && !res.fallbackUsed) firstAttemptSuccesses++;
      totalAiCalls += res.attempts;
      totalTokens += res.usage.totalTokens ?? 0;
    }

    latencies.sort((a, b) => a - b);
    const p50 = latencies[Math.floor(latencies.length * 0.5)] ?? 0;
    const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
    const extraAiCallsPerRequest = (totalAiCalls - SOAK_IDEAS.length) / SOAK_IDEAS.length;
    const firstAttemptRate = (firstAttemptSuccesses / SOAK_IDEAS.length) * 100;
    const avgTokens = totalTokens / SOAK_IDEAS.length;

    console.log(
      "SOAK_MEASURED_RESULTS:",
      JSON.stringify(
        {
          totalIdeas: SOAK_IDEAS.length,
          allValid: true,
          firstAttemptSuccessRatePct: Number(firstAttemptRate.toFixed(1)),
          ladderStepDistribution: stepCounts,
          totalAiCalls,
          extraAiCallsPerRequest: Number(extraAiCallsPerRequest.toFixed(2)),
          latencyP50Ms: Number(p50.toFixed(2)),
          latencyP95Ms: Number(p95.toFixed(2)),
          avgTokensPerRequest: Math.round(avgTokens),
          recentTracesStored: getRecentPlannerTraces(5).length,
        },
        null,
        2
      )
    );

    expect(getRecentPlannerTraces(5).length).toBeGreaterThan(0);
  });
});
