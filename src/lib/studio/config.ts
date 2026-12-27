export const CONCEPT_MODEL_LABEL = "Concept model. Sizes are approximate.";
export const CONCEPT_DRAWING_LABEL = "Concept drawing. Sizes are approximate.";

export interface StudioRuntimeConfig {
  plannerModel: string;
  briefModel: string;
  designerModel: string;
  criticModel: string;
  imageCriticEnabled: boolean;
  builderModel: string;
  reviewerModel: string;
  reviewerEnabled: boolean;
  buildTimeoutMs: number;
  sizeToleranceRatio: number;
  maxParts: number;
  maxRepairRounds: number;
  maxLoopIterations: number;
  maxTriangles: number;
  maxDrawCalls: number;
  maxBuilderTokens: number;
  maxTotalBuildTokens: number;
  maxBuildWallTimeMs: number;
}

function parseBoolEnv(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw === "") return fallback;
  const v = raw.trim().toLowerCase();
  if (v === "true" || v === "1" || v === "yes" || v === "on") return true;
  if (v === "false" || v === "0" || v === "no" || v === "off") return false;
  return fallback;
}

function parseNumberEnv(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function getStudioConfig(): StudioRuntimeConfig {
  const fallbackModel = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const plannerModel = process.env.PLANNER_MODEL?.trim() || fallbackModel;
  return {
    plannerModel,
    briefModel: process.env.STUDIO_BRIEF_MODEL?.trim() || plannerModel,
    designerModel: process.env.STUDIO_DESIGNER_MODEL?.trim() || plannerModel,
    criticModel: process.env.STUDIO_CRITIC_MODEL?.trim() || plannerModel,
    imageCriticEnabled: parseBoolEnv(process.env.STUDIO_IMAGE_CRITIC_ENABLED, false),
    builderModel: process.env.BUILDER_MODEL?.trim() || fallbackModel,
    reviewerModel: process.env.REVIEWER_MODEL?.trim() || fallbackModel,
    reviewerEnabled: parseBoolEnv(process.env.STUDIO_REVIEWER_ENABLED, true),
    buildTimeoutMs: parseNumberEnv(process.env.STUDIO_BUILD_TIMEOUT_MS, 8000, 1000, 30000),
    sizeToleranceRatio: parseNumberEnv(process.env.STUDIO_SIZE_TOLERANCE_RATIO, 0.1, 0.01, 0.5),
    maxParts: 60,
    maxRepairRounds: 2,
    maxLoopIterations: 200,
    maxTriangles: parseNumberEnv(process.env.STUDIO_MAX_TRIANGLES, 150000, 5000, 500000),
    maxDrawCalls: parseNumberEnv(process.env.STUDIO_MAX_DRAW_CALLS, 300, 20, 2000),
    maxBuilderTokens: parseNumberEnv(process.env.STUDIO_MAX_BUILDER_TOKENS, 4096, 512, 16384),
    maxTotalBuildTokens: parseNumberEnv(process.env.STUDIO_MAX_TOTAL_BUILD_TOKENS, 20000, 2048, 100000),
    maxBuildWallTimeMs: parseNumberEnv(process.env.STUDIO_MAX_BUILD_WALL_TIME_MS, 90000, 15000, 180000),
  };
}
