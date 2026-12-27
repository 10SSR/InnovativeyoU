import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";

export type PlannerLadderStep =
  | "primary"
  | "normalise"
  | "salvage"
  | "repair"
  | "auto_simplify"
  | "archetype_fallback"
  | "generic_fallback"
  | "conversational_reply";

export interface PlannerTraceAttempt {
  attempt: number;
  step: PlannerLadderStep;
  stage: "planner" | "planner-repair" | "planner-simplify" | "fallback";
  model: string;
  inputSummary: string;
  rawOutput: string | null;
  normalizedOutput: string | null;
  errors: string[];
  outcome: "ok" | "validation_failed" | "truncated_repaired" | "parse_error" | "error" | "rate_limited" | "fallback_used";
  latencyMs: number;
  promptTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  createdAt: string;
}

export interface PlannerTraceRecord {
  traceId: string;
  referenceId: string;
  uid: string | null;
  projectId: string | null;
  idea: string;
  archetype: string;
  finalStep: PlannerLadderStep;
  fallbackUsed: boolean;
  attempts: PlannerTraceAttempt[];
  createdAt: string;
}

const MAX_IN_MEMORY_TRACES = 100;
const inMemoryTraces: PlannerTraceRecord[] = [];

function truncateStr(val: string | null | undefined, maxLen: number): string | null {
  if (val == null) return null;
  if (val.length <= maxLen) return val;
  return `${val.slice(0, maxLen)}… [truncated ${val.length - maxLen} chars]`;
}

export function createTraceId(prefix = "st"): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}

export function recordPlannerTraceInMemory(trace: PlannerTraceRecord): void {
  const sanitized: PlannerTraceRecord = {
    ...trace,
    idea: truncateStr(trace.idea, 1200) ?? "",
    attempts: trace.attempts.map((a) => ({
      ...a,
      inputSummary: truncateStr(a.inputSummary, 1000) ?? "",
      rawOutput: truncateStr(a.rawOutput, 4000),
      normalizedOutput: truncateStr(a.normalizedOutput, 4000),
      errors: a.errors.slice(0, 20).map((e) => e.slice(0, 300)),
    })),
  };
  inMemoryTraces.unshift(sanitized);
  if (inMemoryTraces.length > MAX_IN_MEMORY_TRACES) {
    inMemoryTraces.length = MAX_IN_MEMORY_TRACES;
  }
}

export function getRecentPlannerTraces(limit = 20): PlannerTraceRecord[] {
  return inMemoryTraces.slice(0, Math.max(1, Math.min(limit, MAX_IN_MEMORY_TRACES)));
}

export async function persistPlannerTrace(trace: PlannerTraceRecord): Promise<void> {
  recordPlannerTraceInMemory(trace);
  if (!isFirebaseAdminConfigured()) return;
  try {
    const db = getAdminDb();
    await db
      .collection("studioPlannerTraces")
      .doc(trace.traceId)
      .set({
        ...trace,
        idea: truncateStr(trace.idea, 1200) ?? "",
        attempts: trace.attempts.map((a) => ({
          ...a,
          inputSummary: truncateStr(a.inputSummary, 1000) ?? "",
          rawOutput: truncateStr(a.rawOutput, 4000),
          normalizedOutput: truncateStr(a.normalizedOutput, 4000),
          errors: a.errors.slice(0, 20).map((e) => e.slice(0, 300)),
        })),
      });
  } catch {
    // Non-fatal: trace persistence must never block or fail the user flow.
  }
}
