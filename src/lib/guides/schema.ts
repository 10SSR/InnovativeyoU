import { z } from "zod";

export const GUIDE_SCHEMA_VERSION = "1.0.0";

export const GuideDifficultySchema = z.enum(["beginner", "intermediate", "advanced"]);

export const GuidePartSchema = z.object({
  id: z.string().optional(),
  sku: z.string().nullable().default(null),
  name: z.string().min(1),
  qty: z.number().int().min(1).max(100).default(1),
  role: z.string().min(1).default("Component"),
  inCatalogue: z.boolean().default(false),
});

export const GuideSafetySchema = z.object({
  level: z.enum(["caution", "warning", "danger"]),
  text: z.string().min(1),
  appliesToSteps: z.array(z.number().int().min(1)).default([]),
});

export const GuideDiagramTypeSchema = z.enum([
  "connection",
  "layout",
  "assembly",
  "flow",
  "signal",
]);

export const GuideDiagramNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  sublabel: z.string().optional(),
  role: z.string().optional(),
});

export const GuideDiagramEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().optional(),
  style: z.enum(["solid", "dashed"]).optional(),
});

export const GuideDiagramCalloutSchema = z.object({
  n: z.number().int().min(1),
  label: z.string().min(1),
  detail: z.string().optional(),
});

export const GuideDiagramSignalSchema = z.object({
  name: z.string().min(1),
  pattern: z.string().min(1), // e.g. "00110011" or "PWM 50%"
  note: z.string().optional(),
});

export const GuideDiagramSchema = z.object({
  type: GuideDiagramTypeSchema.default("connection"),
  title: z.string().min(1).default("Wiring diagram"),
  /** Wire IDs added in this step (e.g. ["w1", "w2"]) */
  wires: z.array(z.string()).optional(),
  /** For `connection` diagrams: 0-based indices into `wiringTable` added in this step */
  wiringIndices: z.array(z.number().int().min(0)).optional(),
  /** For `layout` / `flow` diagrams */
  nodes: z.array(GuideDiagramNodeSchema).optional(),
  edges: z.array(GuideDiagramEdgeSchema).optional(),
  /** For `assembly` diagrams */
  callouts: z.array(GuideDiagramCalloutSchema).optional(),
  /** For `signal` diagrams */
  signals: z.array(GuideDiagramSignalSchema).optional(),
});

export const GuideStepMistakeSchema = z.object({
  mistake: z.string().min(1),
  fix: z.string().min(1),
});

export const GuideStepSchema = z.object({
  n: z.number().int().min(1),
  title: z.string().min(1),
  instruction: z.array(z.string().min(1)).min(1),
  diagram: GuideDiagramSchema,
  check: z.string().min(3, "Every step must include a concrete check"),
  mistakes: z.array(GuideStepMistakeSchema).default([]),
  cautions: z.array(z.string().min(1)).default([]),
  technique: z.string().min(1).nullable().optional(),
});

export const GuideWiringRowSchema = z.object({
  id: z.string().optional(),
  fromPart: z.string().min(1),
  fromPin: z.string().min(1),
  toPart: z.string().min(1),
  toPin: z.string().min(1),
  role: z.string().optional(),
  wireColour: z.string().optional(),
  note: z.string().optional(),
  stepN: z.number().int().min(1).optional(),
});

export const GuideCodeBlockSchema = z.object({
  language: z.string().min(1),
  filename: z.string().min(1),
  content: z.string().min(1),
  explanation: z.string().min(1),
});

export const GuideTroubleshootingSchema = z.object({
  symptom: z.string().min(1),
  likelyCauses: z.array(z.string().min(1)).min(1),
  whatToTry: z.array(z.string().min(1)).min(1),
});

export const GuideSourceSchema = z.object({
  title: z.string().min(1),
  url: z.string().url().optional(),
});

export const GuideCustomPartSuggestionSchema = z.object({
  partName: z.string().min(1),
  description: z.string().min(1),
});

export const GuideSchema = z.object({
  title: z.string().min(3),
  summary: z.string().min(10),
  difficulty: GuideDifficultySchema,
  estimatedTime: z.string().min(2),
  skillsNeeded: z.array(z.string().min(1)).default([]),
  parts: z.array(GuidePartSchema).min(1),
  tools: z.array(z.string().min(1)).default([]),
  safety: z.array(GuideSafetySchema).default([]),
  steps: z.array(GuideStepSchema).min(1).max(20),
  wiringTable: z.array(GuideWiringRowSchema).default([]),
  code: z.array(GuideCodeBlockSchema).optional().default([]),
  troubleshooting: z.array(GuideTroubleshootingSchema).default([]),
  commonMistakesOverall: z.array(z.string().min(1)).default([]),
  cautionsOverall: z.array(z.string().min(1)).default([]),
  techniques: z.array(z.string().min(1)).default([]),
  sources: z.array(GuideSourceSchema).default([]),
  customPartsSuggested: z.array(GuideCustomPartSuggestionSchema).optional().default([]),
  generatedAt: z.string(),
  modelId: z.string(),
  guideVersion: z.union([z.string(), z.number()]).transform(String).default(GUIDE_SCHEMA_VERSION),
});

export type Guide = z.infer<typeof GuideSchema>;
export type GuideStep = z.infer<typeof GuideStepSchema>;
export type GuideDiagram = z.infer<typeof GuideDiagramSchema>;
export type GuideWiringRow = z.infer<typeof GuideWiringRowSchema>;
export type GuidePart = z.infer<typeof GuidePartSchema>;

/**
 * Gemini JSON response schema (subset without server-populated metadata fields).
 */
export const GeminiGuideOutputSchema = GuideSchema.omit({
  generatedAt: true,
  modelId: true,
  guideVersion: true,
});

export type GeminiGuideOutput = z.infer<typeof GeminiGuideOutputSchema>;
