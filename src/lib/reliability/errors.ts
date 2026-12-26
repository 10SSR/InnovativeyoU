import crypto from "node:crypto";

export type ReliabilityErrorCategory =
  | "busy"
  | "timeout"
  | "schema"
  | "verification-blocked"
  | "catalogue"
  | "pdf-render"
  | "unknown";

export interface CategorisedError {
  category: ReliabilityErrorCategory;
  referenceId: string;
  userMessage: string;
  retryable: boolean;
  technicalDetail: string;
}

export function generateReferenceId(prefix = "ref"): string {
  return `${prefix}_${crypto.randomBytes(4).toString("hex")}`;
}

export function classifyError(err: unknown): ReliabilityErrorCategory {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (/\b(429|rate.?limit|quota|too\s+many\s+requests|overloaded|resource.?exhausted)\b/i.test(msg)) {
    return "busy";
  }
  if (/\b(timeout|timed?\s*out|deadline|abort|etimedout)\b/i.test(msg)) {
    return "timeout";
  }
  if (/\b(zod|json|schema|parse|unexpected\s+token|validation)\b/i.test(msg)) {
    return "schema";
  }
  if (/\b(verification|blocked|safety\s+blocker|mains\s+voltage)\b/i.test(msg)) {
    return "verification-blocked";
  }
  if (/\b(sku|catalogue|catalog|product\s+not\s+found|firestore)\b/i.test(msg)) {
    return "catalogue";
  }
  if (/\b(pdf|render|font|glyph|react-pdf|pdf-lib|storage|bucket)\b/i.test(msg)) {
    return "pdf-render";
  }
  return "unknown";
}

const USER_MESSAGE_BY_CATEGORY: Record<ReliabilityErrorCategory, string> = {
  busy: "Our AI is handling a lot of requests right now. Please wait a few seconds and retry.",
  timeout: "That took longer than expected to finish. Tap Retry to resume from saved progress.",
  schema: "The generated draft came back incomplete. Tap Retry to regenerate that step.",
  "verification-blocked": "I held this answer back because a safety or wiring check could not be cleared.",
  catalogue: "I couldn't verify live catalogue pricing right now. Please try again shortly.",
  "pdf-render": "I couldn't finish formatting the full PDF. Tap Retry for a fresh build or simplified file.",
  unknown: "Something unexpected interrupted this step. Tap Retry to continue.",
};

export function toCategorisedError(
  err: unknown,
  explicitCategory?: ReliabilityErrorCategory
): CategorisedError {
  const category = explicitCategory ?? classifyError(err);
  const referenceId = generateReferenceId("ref");
  const technicalDetail = err instanceof Error ? err.message : String(err ?? "unknown");

  return {
    category,
    referenceId,
    userMessage: `${USER_MESSAGE_BY_CATEGORY[category]} (Ref: ${referenceId})`,
    retryable: category !== "verification-blocked",
    technicalDetail: technicalDetail.slice(0, 400),
  };
}
