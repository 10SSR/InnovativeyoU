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

export async function findPlannerTraceByRef(
  referenceId: string
): Promise<PlannerTraceRecord | null> {
  const local = inMemoryTraces.find((t) => t.referenceId === referenceId);
  if (local) return local;
  if (!isFirebaseAdminConfigured()) return null;
  try {
    const db = getAdminDb();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const snap = await Promise.race([
      db.collection("studioPlannerTraces").where("referenceId", "==", referenceId).limit(1).get(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 2500);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
    if (!snap || snap.empty) return null;
    return snap.docs[0]!.data() as PlannerTraceRecord;
  } catch {
    return null;
  }
}

export async function recordStudioErrorTrace(input: {
  referenceId?: string;
  uid: string | null;
  projectId?: string | null;
  idea: string;
  stage: PlannerTraceAttempt["stage"];
  error: unknown;
  statusCode?: number;
}): Promise<string> {
  const referenceId = input.referenceId ?? createTraceId("REF");
  const traceId = createTraceId("TR");
  const message = input.error instanceof Error ? input.error.message : String(input.error ?? "Unknown error");
  const stack = input.error instanceof Error && input.error.stack ? input.error.stack.slice(0, 1200) : null;
  const trace: PlannerTraceRecord = {
    traceId,
    referenceId,
    uid: input.uid,
    projectId: input.projectId ?? null,
    idea: input.idea.slice(0, 1200),
    archetype: "unknown",
    finalStep: "generic_fallback",
    fallbackUsed: false,
    attempts: [
      {
        attempt: 1,
        step: "primary",
        stage: input.stage,
        model: "server",
        inputSummary: `status=${input.statusCode ?? 500}`,
        rawOutput: stack,
        normalizedOutput: null,
        errors: [message.slice(0, 300)],
        outcome: "error",
        latencyMs: 0,
        promptTokens: null,
        outputTokens: null,
        totalTokens: null,
        createdAt: new Date().toISOString(),
      },
    ],
    createdAt: new Date().toISOString(),
  };
  await persistPlannerTrace(trace);
  return referenceId;
}

export async function persistPlannerTrace(trace: PlannerTraceRecord): Promise<void> {
  recordPlannerTraceInMemory(trace);
  if (!isFirebaseAdminConfigured()) return;
  try {
    const db = getAdminDb();
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      db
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
        }),
      new Promise<void>((resolve) => {
        timer = setTimeout(() => resolve(), 2000);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  } catch {
    // Non-fatal: trace persistence must never block or fail the user flow.
  }
}
