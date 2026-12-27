import "server-only";
import { GoogleGenAI, Type, type Content, type Schema } from "@google/genai";
import { normaliseDraft, parseReviewJson } from "./normaliser";
import { withTimeoutAndRetry } from "./circuit-breaker";
import type { ReviewBoardConfig } from "./config";
import type { StructuredDraft } from "./types";

const DRAFT_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ["answerMarkdown", "parts", "wiring", "power", "code", "hazards", "steps", "testPlan"],
  properties: {
    answerMarkdown: { type: Type.STRING },
    assumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
    hazards: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["type", "note"],
        properties: {
          type: {
            type: Type.STRING,
            enum: [
              "lipo_charging",
              "mains_voltage",
              "high_current",
              "rotating_parts",
              "heat",
              "fumes",
              "polarity",
              "logic_level",
              "short_circuit",
              "other",
            ],
          },
          note: { type: Type.STRING },
        },
      },
    },
    parts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["key", "name", "qty", "role"],
        properties: {
          key: { type: Type.STRING },
          name: { type: Type.STRING },
          sku: { type: Type.STRING, nullable: true },
          qty: { type: Type.INTEGER },
          role: { type: Type.STRING },
          inCatalogue: { type: Type.BOOLEAN },
          priceInr: { type: Type.NUMBER, nullable: true },
          availability: {
            type: Type.STRING,
            enum: ["available", "coming_soon", "not_sold", "unknown"],
          },
        },
      },
    },
    wiring: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["from", "to", "signal"],
        properties: {
          from: {
            type: Type.OBJECT,
            required: ["part", "pin"],
            properties: { part: { type: Type.STRING }, pin: { type: Type.STRING } },
          },
          to: {
            type: Type.OBJECT,
            required: ["part", "pin"],
            properties: { part: { type: Type.STRING }, pin: { type: Type.STRING } },
          },
          signal: {
            type: Type.STRING,
            enum: ["power", "ground", "digital", "analog", "pwm", "i2c", "spi", "uart", "motor", "other"],
          },
          voltage: { type: Type.STRING },
          note: { type: Type.STRING },
        },
      },
    },
    power: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["source", "voltage", "maxCurrentA", "loads"],
        properties: {
          source: { type: Type.STRING },
          voltage: { type: Type.STRING },
          maxCurrentA: { type: Type.NUMBER },
          loads: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
    },
    code: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["language", "filename", "content"],
        properties: {
          language: { type: Type.STRING },
          filename: { type: Type.STRING },
          content: { type: Type.STRING },
          boardKey: { type: Type.STRING },
        },
      },
    },
    steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["n", "title", "body"],
        properties: {
          n: { type: Type.INTEGER },
          title: { type: Type.STRING },
          body: { type: Type.STRING },
        },
      },
    },
    testPlan: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["check", "expected"],
        properties: {
          check: { type: Type.STRING },
          expected: { type: Type.STRING },
        },
      },
    },
  },
};

export async function generateStructuredDraftWithGemini(opts: {
  ai: GoogleGenAI;
  model: string;
  systemInstruction: string;
  contents: Content[];
  maxOutputTokens: number;
  cfg: ReviewBoardConfig;
  repairContext?: { previousDraft: StructuredDraft; issues: string[] };
}): Promise<{ draft: StructuredDraft; tokensIn: number; tokensOut: number; durationMs: number } | null> {
  const t0 = Date.now();
  const instructions = opts.repairContext
    ? [
        opts.systemInstruction,
        "",
        "REVIEW BOARD REPAIR PASS: Return a corrected full JSON StructuredDraft fixing ALL issues below.",
        "Keep every valid detail, use exact part names in wiring, include common GND, never wire motors directly to MCU GPIO, never send 5V ECHO into a 3.3V MCU without divider/shifter, and include all safety cautions.",
      ].join("\n")
    : [
        opts.systemInstruction,
        "",
        "Return ONLY a valid JSON StructuredDraft object matching the response schema.",
        "The user-facing wiring table, parts list, and code will be rendered directly from this JSON.",
        "FIRST-DRAFT REQUIREMENTS CHECKLIST (follow strictly):",
        "1. Never invent SKUs or prices — only include SKUs returned by catalogue tools; mark external parts as inCatalogue: false, availability: 'not_sold'.",
        "2. Every powered controller and logic part (ESP32, Arduino, sensors, drivers) MUST have an explicit power supply path (VIN/5V/3V3) traceable to a battery, USB, or regulator.",
        "3. Always include common GND in wiring[], never drive motors or bare relays directly from MCU GPIO.",
        "4. Signal direction matters for level shifting: use a voltage divider/level shifter ONLY when a 5V output drives a 3.3V-only input (e.g. HC-SR04 ECHO -> ESP32). Do NOT add a level shifter for 3.3V ESP32 outputs driving L298N or TB6612FNG logic inputs.",
        "5. For remote-driven RC vehicles, include forward, reverse, left, right, stop, PWM speed control, a failsafe auto-stop timeout, and a placeholder AP password (<SET_STRONG_PASSWORD_8+_CHARS>).",
        "6. List every part referenced in wiring[] inside parts[], and use only real silkscreen pin names.",
        "7. Do not make unsupported claims about parts (e.g., never claim L298N modules have optical isolation).",
      ].join("\n");

  const finalContents: Content[] = opts.repairContext
    ? [
        ...opts.contents,
        {
          role: "user",
          parts: [
            {
              text: JSON.stringify({
                repairIssues: opts.repairContext.issues,
                previousDraft: opts.repairContext.previousDraft,
              }),
            },
          ],
        },
      ]
    : opts.contents;

  const callModel = async (useStrictSchema: boolean, maxTokens: number) => {
    const resp = await withTimeoutAndRetry(
      () =>
        opts.ai.models.generateContent({
          model: opts.model,
          contents: finalContents,
          config: {
            systemInstruction: instructions,
            responseMimeType: "application/json",
            ...(useStrictSchema ? { responseSchema: DRAFT_RESPONSE_SCHEMA } : {}),
            temperature: 0.2,
            maxOutputTokens: maxTokens,
          },
        }),
      { timeoutMs: opts.cfg.perCallTimeoutMs, retries: 1, backoffMs: 350 }
    );
    return resp;
  };

  try {
    const targetTokens = Math.max(opts.maxOutputTokens, 6144);
    let resp = await callModel(true, targetTokens);
    let parsedRaw = parseReviewJson(resp.text ?? "");
    let normalised = normaliseDraft(parsedRaw);

    // Fallback: retry once without strict responseSchema (Gemini sometimes truncates or rejects nested schemas after tool turns)
    if (!normalised) {
      console.warn(
        "[review-board] Strict structured draft parse failed; retrying with JSON-only mode.",
        { finishReason: resp.candidates?.[0]?.finishReason, len: (resp.text ?? "").length }
      );
      resp = await callModel(false, 8192);
      parsedRaw = parseReviewJson(resp.text ?? "");
      normalised = normaliseDraft(parsedRaw);
    }

    if (!normalised) return null;

    return {
      draft: normalised,
      tokensIn: resp.usageMetadata?.promptTokenCount ?? 0,
      tokensOut: resp.usageMetadata?.candidatesTokenCount ?? 0,
      durationMs: Date.now() - t0,
    };
  } catch (err) {
    console.error(
      "Structured draft generation failed (strict), attempting JSON-only fallback:",
      err instanceof Error ? err.message : "unknown"
    );
    try {
      const resp = await callModel(false, 8192);
      const parsedRaw = parseReviewJson(resp.text ?? "");
      const normalised = normaliseDraft(parsedRaw);
      if (!normalised) return null;
      return {
        draft: normalised,
        tokensIn: resp.usageMetadata?.promptTokenCount ?? 0,
        tokensOut: resp.usageMetadata?.candidatesTokenCount ?? 0,
        durationMs: Date.now() - t0,
      };
    } catch (err2) {
      console.error(
        "Structured draft generation failed (fallback):",
        err2 instanceof Error ? err2.message : "unknown"
      );
      return null;
    }
  }
}
