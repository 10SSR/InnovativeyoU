import "server-only";
import { Type, type Schema } from "@google/genai";
import { hasGeminiApiKey, withGeminiKey } from "@/lib/ai/gemini-balancer";
import { z } from "zod";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  GUIDE_SCHEMA_VERSION,
  GuideDifficultySchema,
  GuidePartSchema,
  GuideSafetySchema,
  GuideSchema,
  GuideStepMistakeSchema,
  GuideWiringRowSchema,
  GuideCodeBlockSchema,
  GuideTroubleshootingSchema,
  type Guide,
  type GuideStep,
} from "./schema";
import { getGuideLimitsConfig } from "./limits";
import { validateGuide } from "./validate";
import { runGuideWholeDocumentCheck } from "@/lib/review-board/guide-adapter";
import { consolidateWarnings } from "@/lib/quality/checks";

export interface CatalogueContextItem {
  sku: string;
  name: string;
  availability: "available" | "coming_soon";
  priceInr: number;
  voltage?: string;
  logicLevelV?: number | null;
}

export interface ModelCallResponse {
  text: string;
  finishReason?: string;
  tokensOut?: number;
}

export type PieceModelCaller = (args: {
  stage: string;
  prompt: string;
  systemInstruction: string;
  responseSchema: Schema;
  modelId: string;
  maxOutputTokens: number;
}) => Promise<ModelCallResponse>;

export interface GenerateGuideParams {
  userId?: string;
  guideId?: string;
  prompt: string;
  catalogueItems: CatalogueContextItem[];
  maxSteps?: number;
  onStage?: (stage: string, message: string) => void;
}

export type GenerateGuideOutcome =
  | { ok: true; guide: Guide; warnings: string[] }
  | { ok: false; stage: string; error: string; blockers?: string[] };

// ---------------- Tolerant JSON Parsing ----------------

export function parseTolerantJson(rawText: string): unknown | null {
  let cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  // Fix trailing commas before } or ]
  cleaned = cleaned.replace(/,\s*([}\]])/g, "$1");

  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

// ---------------- Piece Schemas (Small & Simple) ----------------

const PlanPieceSchema = z.object({
  title: z.string().min(3),
  summary: z.string().min(10),
  difficulty: GuideDifficultySchema.catch("beginner"),
  estimatedTime: z.string().min(2).default("1 to 2 hours (estimate)"),
  skillsNeeded: z.array(z.string()).default([]),
  parts: z.array(GuidePartSchema).min(1),
  tools: z.array(z.string()).default([]),
  safety: z.array(GuideSafetySchema).default([]),
  steps: z
    .array(
      z.object({
        n: z.number().int().min(1),
        title: z.string().min(2),
      })
    )
    .min(2)
    .max(12),
});

const WiringPieceSchema = z.object({
  wiringTable: z.array(GuideWiringRowSchema).default([]),
});

const StepPieceSchema = z.object({
  instruction: z.array(z.string().min(1)).min(1),
  wires: z.array(z.string()).default([]),
  diagramType: z
    .enum(["connection", "layout", "assembly", "flow", "signal"])
    .catch("connection"),
  diagramTitle: z.string().min(1).default("Step diagram"),
  check: z.string().min(3),
  mistakes: z
    .array(
      z.union([
        GuideStepMistakeSchema,
        z.string().transform((s) => ({
          mistake: s,
          fix: "Double-check wiring and polarity before powering.",
        })),
      ])
    )
    .default([]),
  cautions: z.array(z.string()).default([]),
  technique: z.string().nullable().optional().default(null),
});

const ExtrasPieceSchema = z.object({
  code: z.array(GuideCodeBlockSchema).default([]),
  troubleshooting: z.array(GuideTroubleshootingSchema).default([]),
  commonMistakesOverall: z.array(z.string()).default([]),
  cautionsOverall: z.array(z.string()).default([]),
  techniques: z.array(z.string()).default([]),
});

const PLAN_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ["title", "summary", "difficulty", "estimatedTime", "parts", "steps"],
  properties: {
    title: { type: Type.STRING },
    summary: { type: Type.STRING },
    difficulty: { type: Type.STRING, enum: ["beginner", "intermediate", "advanced"] },
    estimatedTime: { type: Type.STRING },
    skillsNeeded: { type: Type.ARRAY, items: { type: Type.STRING } },
    parts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["id", "name", "qty", "role", "inCatalogue"],
        properties: {
          id: { type: Type.STRING },
          sku: { type: Type.STRING, nullable: true },
          name: { type: Type.STRING },
          qty: { type: Type.INTEGER },
          role: { type: Type.STRING },
          inCatalogue: { type: Type.BOOLEAN },
        },
      },
    },
    tools: { type: Type.ARRAY, items: { type: Type.STRING } },
    safety: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["level", "text"],
        properties: {
          level: { type: Type.STRING, enum: ["caution", "warning", "danger"] },
          text: { type: Type.STRING },
          appliesToSteps: { type: Type.ARRAY, items: { type: Type.INTEGER } },
        },
      },
    },
    steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["n", "title"],
        properties: {
          n: { type: Type.INTEGER },
          title: { type: Type.STRING },
        },
      },
    },
  },
};

const WIRING_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ["wiringTable"],
  properties: {
    wiringTable: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["id", "fromPart", "fromPin", "toPart", "toPin", "role"],
        properties: {
          id: { type: Type.STRING },
          fromPart: { type: Type.STRING },
          fromPin: { type: Type.STRING },
          toPart: { type: Type.STRING },
          toPin: { type: Type.STRING },
          role: { type: Type.STRING },
          note: { type: Type.STRING },
        },
      },
    },
  },
};

const STEP_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ["instruction", "wires", "diagramType", "diagramTitle", "check", "mistakes", "cautions"],
  properties: {
    instruction: { type: Type.ARRAY, items: { type: Type.STRING } },
    wires: { type: Type.ARRAY, items: { type: Type.STRING } },
    diagramType: { type: Type.STRING, enum: ["connection", "layout", "assembly", "flow", "signal"] },
    diagramTitle: { type: Type.STRING },
    check: { type: Type.STRING },
    mistakes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["mistake", "fix"],
        properties: {
          mistake: { type: Type.STRING },
          fix: { type: Type.STRING },
        },
      },
    },
    cautions: { type: Type.ARRAY, items: { type: Type.STRING } },
    technique: { type: Type.STRING, nullable: true },
  },
};

const EXTRAS_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ["troubleshooting", "commonMistakesOverall", "cautionsOverall", "techniques"],
  properties: {
    code: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["language", "filename", "content", "explanation"],
        properties: {
          language: { type: Type.STRING },
          filename: { type: Type.STRING },
          content: { type: Type.STRING },
          explanation: { type: Type.STRING },
        },
      },
    },
    troubleshooting: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["symptom", "likelyCauses", "whatToTry"],
        properties: {
          symptom: { type: Type.STRING },
          likelyCauses: { type: Type.ARRAY, items: { type: Type.STRING } },
          whatToTry: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
    },
    commonMistakesOverall: { type: Type.ARRAY, items: { type: Type.STRING } },
    cautionsOverall: { type: Type.ARRAY, items: { type: Type.STRING } },
    techniques: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
};

// ---------------- Draft Cache Helpers ----------------

interface GuideDraftCache {
  plan?: z.infer<typeof PlanPieceSchema>;
  wiringTable?: z.infer<typeof GuideWiringRowSchema>[];
  stepsByN?: Record<string, z.infer<typeof StepPieceSchema>>;
  extras?: z.infer<typeof ExtrasPieceSchema>;
}

async function loadDraftCache(userId?: string, guideId?: string): Promise<GuideDraftCache> {
  if (!userId || !guideId || !isFirebaseAdminConfigured()) return {};
  try {
    const snap = await getAdminDb()
      .collection("users")
      .doc(userId)
      .collection("guideDrafts")
      .doc(guideId)
      .get();
    if (!snap.exists) return {};
    return (snap.data() as GuideDraftCache) ?? {};
  } catch {
    return {};
  }
}

async function saveDraftCache(
  userId: string | undefined,
  guideId: string | undefined,
  patch: Partial<GuideDraftCache>
): Promise<void> {
  if (!userId || !guideId || !isFirebaseAdminConfigured()) return;
  try {
    await getAdminDb()
      .collection("users")
      .doc(userId)
      .collection("guideDrafts")
      .doc(guideId)
      .set({ ...patch, updatedAt: new Date().toISOString() }, { merge: true });
  } catch {
    // non-blocking
  }
}

async function clearDraftCache(
  userId: string | undefined,
  guideId: string | undefined
): Promise<void> {
  if (!userId || !guideId || !isFirebaseAdminConfigured()) return;
  try {
    await getAdminDb()
      .collection("users")
      .doc(userId)
      .collection("guideDrafts")
      .doc(guideId)
      .delete();
  } catch {
    // non-blocking
  }
}

// ---------------- Default Gemini Caller ----------------

const defaultPieceCaller: PieceModelCaller = async ({
  prompt,
  systemInstruction,
  responseSchema,
  modelId,
  maxOutputTokens,
}) => {
  if (!hasGeminiApiKey()) throw new Error("GEMINI_API_KEY is not configured");
  const resp = await withGeminiKey((ai) =>
    ai.models.generateContent({
      model: modelId,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema,
        temperature: 0.2,
        maxOutputTokens,
      },
    })
  );
  return {
    text: resp.text ?? "",
    finishReason: resp.candidates?.[0]?.finishReason,
    tokensOut: resp.usageMetadata?.candidatesTokenCount,
  };
};

// ---------------- Piece Runner with Structured Logs & Repair ----------------

async function callPieceWithRepair<T>(opts: {
  stage: string;
  prompt: string;
  systemInstruction: string;
  schema: z.ZodType<T>;
  responseSchema: Schema;
  primaryModel: string;
  fallbackModel?: string;
  maxOutputTokens: number;
  caller: PieceModelCaller;
  normalize?: (raw: unknown) => unknown;
}): Promise<{ ok: true; data: T; modelUsed: string } | { ok: false; error: string }> {
  const models = opts.fallbackModel && opts.fallbackModel !== opts.primaryModel
    ? [opts.primaryModel, opts.fallbackModel]
    : [opts.primaryModel];

  let lastError = "Invalid JSON response";

  for (const modelId of models) {
    let currentPrompt = opts.prompt;
    // up to 3 attempts per model (initial + 2 repairs/concise retries)
    for (let attempt = 1; attempt <= 3; attempt++) {
      const t0 = Date.now();
      let finishReason: string | undefined;
      let tokensOut: number | undefined;
      let zodIssues: string[] = [];

      try {
        const res = await opts.caller({
          stage: opts.stage,
          prompt: currentPrompt,
          systemInstruction: opts.systemInstruction,
          responseSchema: opts.responseSchema,
          modelId,
          maxOutputTokens: opts.maxOutputTokens,
        });
        finishReason = res.finishReason;
        tokensOut = res.tokensOut;

        if (finishReason === "MAX_TOKENS") {
          console.info(
            JSON.stringify({
              event: "guide_piece",
              stage: opts.stage,
              modelId,
              attempt,
              finishReason,
              tokensOut,
              maxOutputTokens: opts.maxOutputTokens,
              durationMs: Date.now() - t0,
            })
          );
          currentPrompt = `${opts.prompt}\n\nIMPORTANT: Be concise with short sentences so the JSON completes well within token limits.`;
          lastError = "Output truncated (MAX_TOKENS)";
          continue;
        }

        const rawParsed = parseTolerantJson(res.text);
        if (!rawParsed) {
          zodIssues = ["root: invalid JSON syntax"];
          console.info(
            JSON.stringify({
              event: "guide_piece",
              stage: opts.stage,
              modelId,
              attempt,
              finishReason,
              tokensOut,
              zodIssues,
              durationMs: Date.now() - t0,
            })
          );
          currentPrompt = `${opts.prompt}\n\nYour previous response was not valid JSON. Return ONLY a valid JSON object.`;
          lastError = "Invalid JSON syntax";
          continue;
        }

        const normalized = opts.normalize ? opts.normalize(rawParsed) : rawParsed;
        const parsed = opts.schema.safeParse(normalized);
        if (parsed.success) {
          console.info(
            JSON.stringify({
              event: "guide_piece",
              stage: opts.stage,
              modelId,
              attempt,
              finishReason,
              tokensOut,
              zodIssues: [],
              durationMs: Date.now() - t0,
            })
          );
          return { ok: true, data: parsed.data, modelUsed: modelId };
        }

        zodIssues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`);
        console.info(
          JSON.stringify({
            event: "guide_piece",
            stage: opts.stage,
            modelId,
            attempt,
            finishReason,
            tokensOut,
            zodIssues,
            durationMs: Date.now() - t0,
          })
        );
        currentPrompt = `${opts.prompt}\n\nPrevious JSON failed validation on: ${zodIssues.join("; ")}. Fix those fields and return valid JSON.`;
        lastError = `Validation failed on ${zodIssues[0] ?? "fields"}`;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "unknown";
        console.info(
          JSON.stringify({
            event: "guide_piece_error",
            stage: opts.stage,
            modelId,
            attempt,
            error: msg.slice(0, 160),
            durationMs: Date.now() - t0,
          })
        );
        lastError = "Model request failed";
      }
    }
  }

  return { ok: false, error: lastError };
}

// ---------------- Main Piece-by-Piece Orchestrator ----------------

export async function generateStructuredGuide(
  params: GenerateGuideParams,
  caller: PieceModelCaller = defaultPieceCaller
): Promise<GenerateGuideOutcome> {
  const cfg = getGuideLimitsConfig();
  const maxSteps = Math.min(10, params.maxSteps ?? cfg.MAX_STEPS);
  const primaryModel = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const fallbackModel =
    process.env.GEMINI_GUIDE_FALLBACK_MODEL ||
    process.env.GEMINI_DEGRADED_MODEL ||
    "gemini-2.5-flash";

  const draft = await loadDraftCache(params.userId, params.guideId);
  const brief = params.prompt.slice(0, cfg.MAX_PROMPT_CHARS);

  const catalogueSummary = params.catalogueItems
    .slice(0, 35)
    .map(
      (p) =>
        `- SKU: ${p.sku} | Name: ${p.name} | Status: ${p.availability} | Price: Rs.${p.priceInr}${p.logicLevelV ? ` | Logic: ${p.logicLevelV}V` : ""}`
    )
    .join("\n");

  const baseSystem = `You are InnovativeyoU AI's hardware guide builder. Return ONLY valid JSON. Never invent statistics (no "90% of beginners"). Use generic descriptive project names (for example, "Open-Wheel RC Racer" instead of trademarked brand/franchise names).`;

  // 1. PLAN
  let plan = draft.plan;
  let modelUsed = primaryModel;
  if (!plan) {
    params.onStage?.("planning", "Planning project steps & parts...");
    const planRes = await callPieceWithRepair({
      stage: "plan",
      prompt: [
        `Project brief: ${brief}`,
        `Create a concise build plan with 4 to ${Math.min(8, maxSteps)} steps.`,
        "Ground parts in the catalogue below when matching (copy exact SKU and set inCatalogue: true; otherwise sku: null, inCatalogue: false).",
        "Give each part a short lowercase id (e.g. 'uno', 'l298n', 'hcsr04', 'batt').",
        "For lithium/battery projects include a 'danger' safety item. For mains AC, include a 'danger' item advising a licensed electrician or certified power module.",
        "",
        "Catalogue:",
        catalogueSummary || "(No catalogue items loaded)",
      ].join("\n"),
      systemInstruction: baseSystem,
      schema: PlanPieceSchema,
      responseSchema: PLAN_RESPONSE_SCHEMA,
      primaryModel,
      fallbackModel,
      maxOutputTokens: 2048,
      caller,
    });
    if (!planRes.ok) {
      return { ok: false, stage: "planning", error: "Could not create the project plan. Please retry." };
    }
    plan = planRes.data;
    modelUsed = planRes.modelUsed;
    await saveDraftCache(params.userId, params.guideId, { plan });
  }

  // 2. WIRING TABLE
  let wiringTable = draft.wiringTable;
  if (!wiringTable) {
    params.onStage?.("wiring", "Checking wiring & safety...");
    const partListStr = plan.parts
      .map((p) => `${p.id ?? p.name}: ${p.name}`)
      .join(", ");
    const wiringRes = await callPieceWithRepair({
      stage: "wiring",
      prompt: [
        `Project: ${plan.title}`,
        `Parts (use exact part names in fromPart/toPart): ${partListStr}`,
        `Steps: ${plan.steps.map((s) => `${s.n}. ${s.title}`).join(" | ")}`,
        "Return wiringTable[] rows with id ('w1', 'w2', ...), fromPart, fromPin, toPart, toPin, role ('power' | 'ground' | 'signal').",
        "SAFETY RULES: Include common GND connections. Never wire motors directly to MCU GPIO (use motor driver). Never wire 5V sensor ECHO directly into a 3.3V MCU (ESP32/Pico) without a level shifter or voltage divider.",
      ].join("\n"),
      systemInstruction: baseSystem,
      schema: WiringPieceSchema,
      responseSchema: WIRING_RESPONSE_SCHEMA,
      primaryModel,
      fallbackModel,
      maxOutputTokens: 2048,
      caller,
    });
    if (!wiringRes.ok) {
      return { ok: false, stage: "wiring", error: "Could not generate the wiring table. Please retry." };
    }
    wiringTable = wiringRes.data.wiringTable.map((w, idx) => ({
      ...w,
      id: w.id || `w${idx + 1}`,
    }));
    await saveDraftCache(params.userId, params.guideId, { wiringTable });
  }

  const buildEarlyGuide = (
    currentPlan: z.infer<typeof PlanPieceSchema>,
    currentWiring: z.infer<typeof GuideWiringRowSchema>[]
  ): Guide => ({
    title: currentPlan.title,
    summary: currentPlan.summary,
    difficulty: currentPlan.difficulty,
    estimatedTime: currentPlan.estimatedTime,
    skillsNeeded: currentPlan.skillsNeeded,
    parts: currentPlan.parts,
    tools: currentPlan.tools,
    safety: currentPlan.safety,
    wiringTable: currentWiring,
    steps: currentPlan.steps.map((s) => ({
      n: s.n,
      title: s.title,
      instruction: [s.title],
      diagram: { type: "connection", title: s.title, wires: [] },
      check: "Verify wiring against table.",
      mistakes: [],
      cautions: [],
      technique: null,
    })),
    code: [],
    troubleshooting: [],
    commonMistakesOverall: [],
    cautionsOverall: [],
    techniques: [],
    sources: [],
    customPartsSuggested: [],
    generatedAt: new Date().toISOString(),
    modelId: modelUsed,
    guideVersion: GUIDE_SCHEMA_VERSION,
  });

  // Early wiring safety validation (Phase 4) before spending tokens on steps
  let earlyCheck = validateGuide(buildEarlyGuide(plan, wiringTable));
  if (!earlyCheck.valid) {
    // Attempt one targeted wiring repair before failing
    const isWiringFixable = earlyCheck.blockers.every(
      (b) =>
        /wiring row|common ground|logic-level|motor/i.test(b)
    );
    if (isWiringFixable) {
      params.onStage?.("wiring", "Refining wiring & safety checks...");
      const partListStr = plan.parts
        .map((p) => `${p.id ?? p.name}: ${p.name}`)
        .join(", ");
      const repairRes = await callPieceWithRepair({
        stage: "wiring",
        prompt: [
          `Project: ${plan.title}`,
          `Parts (use EXACT part names in fromPart/toPart): ${partListStr}`,
          `Steps: ${plan.steps.map((s) => `${s.n}. ${s.title}`).join(" | ")}`,
          `The previous wiring table failed these checks — FIX ALL OF THEM:`,
          ...earlyCheck.blockers.map((b) => `- ${b}`),
          "Return wiringTable[] rows with id ('w1', 'w2', ...), fromPart, fromPin, toPart, toPin, role ('power' | 'ground' | 'signal').",
          "Ensure a common GND row exists, every fromPart/toPart matches a listed part name exactly, motors go through a motor driver (never MCU GPIO), and 5V sensor ECHO signals into 3.3V MCUs use a voltage divider or level shifter noted in `note`.",
        ].join("\n"),
        systemInstruction: baseSystem,
        schema: WiringPieceSchema,
        responseSchema: WIRING_RESPONSE_SCHEMA,
        primaryModel,
        fallbackModel,
        maxOutputTokens: 2048,
        caller,
      });
      if (repairRes.ok) {
        wiringTable = repairRes.data.wiringTable.map((w, idx) => ({
          ...w,
          id: w.id || `w${idx + 1}`,
        }));
        await saveDraftCache(params.userId, params.guideId, { wiringTable });
        earlyCheck = validateGuide(buildEarlyGuide(plan, wiringTable));
      }
    }
  }

  if (!earlyCheck.valid) {
    // Clear poisoned draft cache so pressing Retry regenerates fresh content instead of repeating the same error
    await clearDraftCache(params.userId, params.guideId);
    return {
      ok: false,
      stage: "validating",
      error: earlyCheck.blockers[0] ?? "Wiring failed safety validation.",
      blockers: earlyCheck.blockers,
    };
  }

  // 3. PARALLEL STEP CALLS (with draft cache per step)
  const stepsByN: Record<string, z.infer<typeof StepPieceSchema>> = {
    ...(draft.stepsByN ?? {}),
  };
  const totalSteps = plan.steps.length;
  const wiringSummary = wiringTable
    .map((w, i) => `${w.id || `w${i + 1}`}: ${w.fromPart}(${w.fromPin}) -> ${w.toPart}(${w.toPin}) [${w.role ?? "signal"}]`)
    .join("\n");

  let completedCount = Object.keys(stepsByN).length;
  params.onStage?.("steps", `Writing steps (${completedCount}/${totalSteps})...`);

  const stepResults = await Promise.all(
    plan.steps.map(async (s) => {
      const key = String(s.n);
      if (stepsByN[key]) {
        return { n: s.n, ok: true as const, data: stepsByN[key]! };
      }
      const res = await callPieceWithRepair({
        stage: `step_${s.n}`,
        prompt: [
          `Project: ${plan.title}`,
          `Write Step ${s.n} of ${totalSteps}: "${s.title}"`,
          `Wiring table (reference wire IDs added in this step in wires[], or [] if mechanical/code step):\n${wiringSummary || "(none)"}`,
          "Return instruction[] (2-4 clear numbered actions), wires[] (wire IDs added in this step), diagramType ('connection' or 'assembly' or 'flow'), diagramTitle, check (concrete observable test), mistakes[] ({mistake, fix}), cautions[], technique.",
        ].join("\n"),
        systemInstruction: baseSystem,
        schema: StepPieceSchema,
        responseSchema: STEP_RESPONSE_SCHEMA,
        primaryModel,
        fallbackModel,
        maxOutputTokens: 1536,
        caller,
      });

      if (res.ok) {
        stepsByN[key] = res.data;
        completedCount++;
        params.onStage?.("steps", `Writing steps (${completedCount}/${totalSteps})...`);
        await saveDraftCache(params.userId, params.guideId, { stepsByN });
        return { n: s.n, ok: true as const, data: res.data };
      }
      return { n: s.n, ok: false as const, error: res.error };
    })
  );

  const failedStep = stepResults.find((r) => !r.ok);
  if (failedStep && !failedStep.ok) {
    return {
      ok: false,
      stage: `step_${failedStep.n}`,
      error: `Could not finish step ${failedStep.n}. Press Retry to resume from saved progress.`,
    };
  }

  // 4. EXTRAS (code + troubleshooting + summary)
  let extras = draft.extras;
  if (!extras) {
    params.onStage?.("extras", "Adding code & troubleshooting...");
    const extrasRes = await callPieceWithRepair({
      stage: "extras",
      prompt: [
        `Project: ${plan.title}`,
        `Parts: ${plan.parts.map((p) => p.name).join(", ")}`,
        `Wiring:\n${wiringSummary}`,
        "Return code[] (complete commented sketch if programmable, else []), troubleshooting[] (4-6 symptoms), commonMistakesOverall[], cautionsOverall[], techniques[].",
      ].join("\n"),
      systemInstruction: baseSystem,
      schema: ExtrasPieceSchema,
      responseSchema: EXTRAS_RESPONSE_SCHEMA,
      primaryModel,
      fallbackModel,
      maxOutputTokens: 3072,
      caller,
    });
    if (!extrasRes.ok) {
      return {
        ok: false,
        stage: "extras",
        error: "Could not finish the code and troubleshooting section. Press Retry to resume.",
      };
    }
    extras = extrasRes.data;
    await saveDraftCache(params.userId, params.guideId, { extras });
  }

  // 5. ASSEMBLE & FINAL ZOD CHECK
  const wireIndexById = new Map<string, number>();
  wiringTable.forEach((w, idx) => {
    if (w.id) wireIndexById.set(w.id, idx);
  });

  const assembledSteps: GuideStep[] = plan.steps.map((s) => {
    const piece = stepsByN[String(s.n)]!;
    const wiringIndices = piece.wires
      .map((wid) => wireIndexById.get(wid))
      .filter((idx): idx is number => idx !== undefined);

    return {
      n: s.n,
      title: s.title,
      instruction: piece.instruction,
      diagram: {
        type: piece.diagramType,
        title: piece.diagramTitle,
        wires: piece.wires,
        wiringIndices,
      },
      check: piece.check,
      mistakes: piece.mistakes,
      cautions: piece.cautions,
      technique: piece.technique ?? null,
    };
  });

  const assembled: Guide = {
    title: plan.title,
    summary: plan.summary,
    difficulty: plan.difficulty,
    estimatedTime: plan.estimatedTime,
    skillsNeeded: plan.skillsNeeded,
    parts: plan.parts,
    tools: plan.tools,
    safety: plan.safety,
    wiringTable,
    steps: assembledSteps,
    code: extras.code,
    troubleshooting: extras.troubleshooting,
    commonMistakesOverall: extras.commonMistakesOverall,
    cautionsOverall: extras.cautionsOverall,
    techniques: extras.techniques,
    sources: [],
    customPartsSuggested: [],
    generatedAt: new Date().toISOString(),
    modelId: modelUsed,
    guideVersion: GUIDE_SCHEMA_VERSION,
  };

  const finalZod = GuideSchema.safeParse(assembled);
  if (!finalZod.success) {
    return {
      ok: false,
      stage: "assemble",
      error: "Guide assembly failed validation. Please retry.",
    };
  }

  const finalValidation = validateGuide(finalZod.data);
  if (!finalValidation.valid) {
    await clearDraftCache(params.userId, params.guideId);
    return {
      ok: false,
      stage: "validating",
      error: finalValidation.blockers[0] ?? "Guide failed safety validation.",
      blockers: finalValidation.blockers,
    };
  }

  // Review Board whole-document check before releasing PDF bytes
  const catFacts = params.catalogueItems.map((c) => ({
    sku: c.sku,
    name: c.name,
    priceInr: c.priceInr,
    availability: c.availability,
  }));
  let wholeDocCheck = runGuideWholeDocumentCheck(finalZod.data, catFacts);

  // If code pins or board target don't match the wiring table, run ONE targeted repair on `extras`
  // WITHOUT weakening any safety check.
  if (!wholeDocCheck.allPassed) {
    const failedChecks = wholeDocCheck.checks.filter((c) => c.status === "fail");
    const onlyCodeMismatch = failedChecks.every(
      (c) => c.id === "code_pin_mismatch" || c.id === "code_board_mismatch"
    );
    if (onlyCodeMismatch) {
      params.onStage?.("extras", "Aligning code pins with wiring table...");
      const repairExtras = await callPieceWithRepair({
        stage: "extras",
        prompt: [
          `Project: ${plan.title}`,
          `Parts: ${plan.parts.map((p) => p.name).join(", ")}`,
          `Wiring table (STRICT SOURCE OF TRUTH — use ONLY these exact pin numbers and board):\n${wiringSummary}`,
          `Previous code failed verification — FIX ALL OF THESE:`,
          ...failedChecks.map((f) => `- ${f.explanation} (${f.fixHint ?? "Match wiring table exactly."})`),
          "Return code[] (complete commented sketch using ONLY the pins listed in the wiring table above), troubleshooting[] (4-6 symptoms), commonMistakesOverall[], cautionsOverall[], techniques[].",
        ].join("\n"),
        systemInstruction: baseSystem,
        schema: ExtrasPieceSchema,
        responseSchema: EXTRAS_RESPONSE_SCHEMA,
        primaryModel,
        fallbackModel,
        maxOutputTokens: 3072,
        caller,
      });
      if (repairExtras.ok) {
        extras = repairExtras.data;
        await saveDraftCache(params.userId, params.guideId, { extras });
        const repairedGuide = { ...finalZod.data, code: extras.code };
        wholeDocCheck = runGuideWholeDocumentCheck(repairedGuide, catFacts);
        if (wholeDocCheck.allPassed) {
          finalZod.data.code = extras.code;
        }
      }
    }
  }

  if (!wholeDocCheck.allPassed) {
    const failedMessages = wholeDocCheck.checks
      .filter((c) => c.status === "fail")
      .map((c) => `${c.label}: ${c.explanation}`);
    await clearDraftCache(params.userId, params.guideId);
    return {
      ok: false,
      stage: "validating",
      error: failedMessages[0] ?? "Guide failed whole-document Review Board checks.",
      blockers: failedMessages,
    };
  }

  const combinedWarnings = consolidateWarnings([
    ...finalValidation.warnings,
    ...wholeDocCheck.checks
      .filter((c) => c.status === "warn")
      .map((c) => `${c.label}: ${c.explanation}`),
  ], 6);

  return { ok: true, guide: finalZod.data, warnings: combinedWarnings };
}
