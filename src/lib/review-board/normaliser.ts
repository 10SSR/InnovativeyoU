import { StructuredDraftSchema } from "./draft-schema";
import type { StructuredDraft } from "./types";

const VALID_HAZARD_TYPES = new Set([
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
]);

const VALID_SIGNALS = new Set([
  "power",
  "ground",
  "digital",
  "analog",
  "pwm",
  "i2c",
  "spi",
  "uart",
  "motor",
  "other",
]);

function coerceNumber(val: unknown, fallback: number): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const cleaned = val.replace(/[^0-9.-]/g, "");
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function asArray(val: unknown): unknown[] {
  return Array.isArray(val) ? val : [];
}

function asString(val: unknown, fallback = ""): string {
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  return fallback;
}

/**
 * Deterministic normaliser run before Zod validation.
 * Fixes harmless LLM formatting slips (numeric strings, unknown enums -> "other",
 * missing optional arrays, shorthand endpoint strings) without inventing specs.
 */
export function normaliseDraft(raw: unknown): StructuredDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const parts = asArray(obj.parts)
    .map((p, idx) => {
      if (!p || typeof p !== "object") return null;
      const item = p as Record<string, unknown>;
      const name = asString(item.name).trim();
      const key = asString(item.key).trim() || `part_${idx + 1}`;
      if (!name) return null;
      const rawSku = item.sku != null ? asString(item.sku).trim() : null;
      const rawPrice = item.priceInr;
      const rawAvail = asString(item.availability).toLowerCase();
      const availability =
        rawAvail === "available" ||
        rawAvail === "coming_soon" ||
        rawAvail === "not_sold" ||
        rawAvail === "unknown"
          ? rawAvail
          : undefined;

      return {
        key,
        name,
        sku: rawSku || null,
        qty: Math.max(1, Math.round(coerceNumber(item.qty, 1))),
        role: asString(item.role, "component").trim() || "component",
        inCatalogue: typeof item.inCatalogue === "boolean" ? item.inCatalogue : undefined,
        priceInr: rawPrice != null && rawPrice !== "" ? coerceNumber(rawPrice, 0) : null,
        availability,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const wiring = asArray(obj.wiring)
    .map((w) => {
      if (!w || typeof w !== "object") return null;
      const item = w as Record<string, unknown>;
      const fromObj = (item.from && typeof item.from === "object" ? item.from : {}) as Record<
        string,
        unknown
      >;
      const toObj = (item.to && typeof item.to === "object" ? item.to : {}) as Record<
        string,
        unknown
      >;
      const fromPart = asString(fromObj.part ?? item.fromPart).trim();
      const fromPin = asString(fromObj.pin ?? item.fromPin).trim();
      const toPart = asString(toObj.part ?? item.toPart).trim();
      const toPin = asString(toObj.pin ?? item.toPin).trim();
      if (!fromPart || !fromPin || !toPart || !toPin) return null;

      const sigRaw = asString(item.signal, "other").toLowerCase().trim();
      const signal = VALID_SIGNALS.has(sigRaw) ? sigRaw : "other";
      return {
        from: { part: fromPart, pin: fromPin },
        to: { part: toPart, pin: toPin },
        signal,
        voltage: asString(item.voltage).trim(),
        note: asString(item.note).trim(),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const hazards = asArray(obj.hazards)
    .map((h) => {
      if (typeof h === "string") {
        return { type: "other", note: h.trim() };
      }
      if (!h || typeof h !== "object") return null;
      const item = h as Record<string, unknown>;
      const t = asString(item.type, "other").toLowerCase().trim();
      return {
        type: VALID_HAZARD_TYPES.has(t) ? t : "other",
        note: asString(item.note).trim(),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null && Boolean(x.note));

  const power = asArray(obj.power)
    .map((pw) => {
      if (!pw || typeof pw !== "object") return null;
      const item = pw as Record<string, unknown>;
      const source = asString(item.source).trim();
      if (!source) return null;
      return {
        source,
        voltage: asString(item.voltage).trim(),
        maxCurrentA: Math.max(0, coerceNumber(item.maxCurrentA, 0)),
        loads: asArray(item.loads).map((l) => asString(l).trim()).filter(Boolean),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const code = asArray(obj.code)
    .map((c) => {
      if (!c || typeof c !== "object") return null;
      const item = c as Record<string, unknown>;
      const content = asString(item.content);
      if (!content.trim()) return null;
      return {
        language: asString(item.language, "cpp").trim() || "cpp",
        filename: asString(item.filename, "sketch.ino").trim() || "sketch.ino",
        content,
        boardKey: item.boardKey ? asString(item.boardKey).trim() : undefined,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const steps = asArray(obj.steps)
    .map((s, idx) => {
      if (!s || typeof s !== "object") return null;
      const item = s as Record<string, unknown>;
      return {
        n: Math.max(1, Math.round(coerceNumber(item.n, idx + 1))),
        title: asString(item.title, `Step ${idx + 1}`).trim(),
        body: asString(item.body).trim(),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const testPlan = asArray(obj.testPlan)
    .map((t) => {
      if (!t || typeof t !== "object") return null;
      const item = t as Record<string, unknown>;
      const check = asString(item.check).trim();
      const expected = asString(item.expected).trim();
      if (!check) return null;
      return { check, expected };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const candidate = {
    answerMarkdown: asString(obj.answerMarkdown).trim(),
    assumptions: asArray(obj.assumptions).map((a) => asString(a).trim()).filter(Boolean),
    hazards,
    parts,
    wiring,
    power,
    code,
    steps,
    testPlan,
  };

  const parsed = StructuredDraftSchema.safeParse(candidate);
  if (!parsed.success) return null;
  return parsed.data as StructuredDraft;
}

/**
 * Tolerant JSON parser for LLM responses that may include markdown code fences
 * or trailing commas.
 */
export function parseReviewJson(rawText: string): unknown | null {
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
  cleaned = cleaned.replace(/,\s*([}\]])/g, "$1");

  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}
