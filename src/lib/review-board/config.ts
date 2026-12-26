export interface ReviewBoardConfig {
  drafterModel: string;
  safetyReviewerModel: string;
  codeReviewerModel: string;
  judgeModel: string;
  triageModel: string;
  maxRepairRounds: number;
  perCallTimeoutMs: number;
  totalWallTimeMs: number;
  maxTotalTokens: number;
  maxModelCalls: number;
  circuitBreakerFailureThreshold: number;
  circuitBreakerResetMs: number;
  cacheTtlMs: number;
  cacheMaxEntries: number;
}

function envPositiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/**
 * Loads Review Board configuration strictly from environment variables.
 * Never hardcodes secrets or reads .env files directly.
 */
export function getReviewBoardConfig(): ReviewBoardConfig {
  const fallbackModel = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const cheapFallback = process.env.GEMINI_DEGRADED_MODEL || fallbackModel;

  return {
    drafterModel: process.env.DRAFTER_MODEL || fallbackModel,
    safetyReviewerModel: process.env.SAFETY_REVIEWER_MODEL || cheapFallback,
    codeReviewerModel: process.env.CODE_REVIEWER_MODEL || cheapFallback,
    judgeModel: process.env.JUDGE_MODEL || cheapFallback,
    triageModel: process.env.TRIAGE_MODEL || cheapFallback,
    maxRepairRounds: Math.min(2, envPositiveInt("REVIEW_BOARD_MAX_REPAIR_ROUNDS", 2)),
    perCallTimeoutMs: envPositiveInt("REVIEW_BOARD_CALL_TIMEOUT_MS", 15_000),
    totalWallTimeMs: envPositiveInt("REVIEW_BOARD_WALL_TIME_MS", 55_000),
    maxTotalTokens: envPositiveInt("REVIEW_BOARD_MAX_TOTAL_TOKENS", 24_000),
    maxModelCalls: envPositiveInt("REVIEW_BOARD_MAX_MODEL_CALLS", 10),
    circuitBreakerFailureThreshold: envPositiveInt("REVIEW_BOARD_CB_THRESHOLD", 3),
    circuitBreakerResetMs: envPositiveInt("REVIEW_BOARD_CB_RESET_MS", 60_000),
    cacheTtlMs: envPositiveInt("REVIEW_BOARD_CACHE_TTL_MS", 10 * 60_000),
    cacheMaxEntries: envPositiveInt("REVIEW_BOARD_CACHE_MAX_ENTRIES", 200),
  };
}
