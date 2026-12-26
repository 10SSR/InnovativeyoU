import { z } from "zod";

export const HazardTypeSchema = z.enum([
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

export const WireSignalSchema = z.enum([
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

export const StructuredDraftSchema = z.object({
  answerMarkdown: z.string().default(""),
  assumptions: z.array(z.string()).default([]),
  hazards: z
    .array(
      z.object({
        type: HazardTypeSchema.catch("other"),
        note: z.string().default(""),
      })
    )
    .default([]),
  parts: z
    .array(
      z.object({
        key: z.string().min(1),
        name: z.string().min(1),
        sku: z.string().nullable().optional(),
        qty: z.number().int().min(1).default(1),
        role: z.string().default("component"),
        inCatalogue: z.boolean().optional(),
        priceInr: z.number().nullable().optional(),
        availability: z.enum(["available", "coming_soon", "not_sold", "unknown"]).optional(),
      })
    )
    .default([]),
  wiring: z
    .array(
      z.object({
        from: z.object({ part: z.string().min(1), pin: z.string().min(1) }),
        to: z.object({ part: z.string().min(1), pin: z.string().min(1) }),
        signal: WireSignalSchema.catch("other"),
        voltage: z.string().optional().default(""),
        note: z.string().optional().default(""),
      })
    )
    .default([]),
  power: z
    .array(
      z.object({
        source: z.string().min(1),
        voltage: z.string().default(""),
        maxCurrentA: z.number().nonnegative().default(0),
        loads: z.array(z.string()).default([]),
      })
    )
    .default([]),
  code: z
    .array(
      z.object({
        language: z.string().default("cpp"),
        filename: z.string().default("sketch.ino"),
        content: z.string().default(""),
        boardKey: z.string().optional(),
      })
    )
    .default([]),
  steps: z
    .array(
      z.object({
        n: z.number().int().min(1),
        title: z.string().default(""),
        body: z.string().default(""),
      })
    )
    .default([]),
  testPlan: z
    .array(
      z.object({
        check: z.string().default(""),
        expected: z.string().default(""),
      })
    )
    .default([]),
});

export type ValidatedStructuredDraft = z.infer<typeof StructuredDraftSchema>;

export const ReviewerReportSchema = z.object({
  verdict: z.enum(["ok", "issues"]).catch("issues"),
  issues: z
    .array(
      z.object({
        severity: z.enum(["high", "medium", "low"]).catch("medium"),
        area: z.string().default("general"),
        description: z.string().default(""),
        suggestedFix: z.string().default(""),
      })
    )
    .default([]),
});
