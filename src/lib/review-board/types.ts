export type RiskTier = 0 | 1 | 2 | 3;

export type CheckStatus = "pass" | "warn" | "fail" | "skipped";

export type IssueSeverity = "high" | "medium" | "low";

export type JudgeVerdict = "PASS" | "FIX" | "BLOCK";

export type PipelineOutcome = "passed" | "fixed" | "blocked" | "degraded";

export type ReviewStage =
  | "understanding"
  | "drafting"
  | "checking_wiring"
  | "reviewing_safety"
  | "finalising";

export interface StageEvent {
  stage: ReviewStage;
  label: string;
  detail?: string;
}

export interface HazardItem {
  type:
    | "lipo_charging"
    | "mains_voltage"
    | "high_current"
    | "rotating_parts"
    | "heat"
    | "fumes"
    | "polarity"
    | "logic_level"
    | "short_circuit"
    | "other";
  note: string;
}

export interface DraftPart {
  key: string;
  name: string;
  sku?: string | null;
  qty: number;
  role: string;
  inCatalogue?: boolean;
  priceInr?: number | null;
  availability?: "available" | "coming_soon" | "not_sold" | "unknown";
}

export interface DraftWireEndpoint {
  part: string;
  pin: string;
}

export interface DraftWire {
  from: DraftWireEndpoint;
  to: DraftWireEndpoint;
  signal: "power" | "ground" | "digital" | "analog" | "pwm" | "i2c" | "spi" | "uart" | "motor" | "other";
  voltage?: string;
  note?: string;
}

export interface DraftPowerRail {
  source: string;
  voltage: string;
  maxCurrentA: number;
  loads: string[];
}

export interface DraftCodeBlock {
  language: string;
  filename: string;
  content: string;
  boardKey?: string;
}

export interface DraftStep {
  n: number;
  title: string;
  body: string;
}

export interface DraftTestPlanItem {
  check: string;
  expected: string;
}

export interface StructuredDraft {
  answerMarkdown: string;
  assumptions: string[];
  hazards: HazardItem[];
  parts: DraftPart[];
  wiring: DraftWire[];
  power: DraftPowerRail[];
  code: DraftCodeBlock[];
  steps: DraftStep[];
  testPlan: DraftTestPlanItem[];
}

export interface DeterministicCheckResult {
  id: string;
  label: string;
  status: CheckStatus;
  partId?: string;
  pin?: string;
  explanation: string;
  fixHint?: string;
  autoFixable?: boolean;
}

export interface DeterministicReport {
  checks: DeterministicCheckResult[];
  failedCount: number;
  warnCount: number;
  passedCount: number;
  skippedCount: number;
  allPassed: boolean;
}

export interface ReviewerIssue {
  severity: IssueSeverity;
  area: string;
  description: string;
  suggestedFix: string;
}

export interface ReviewerReport {
  reviewer: "safety" | "code";
  verdict: "ok" | "issues" | "unavailable";
  issues: ReviewerIssue[];
  modelUsed?: string;
  durationMs: number;
  tokensIn?: number;
  tokensOut?: number;
  cached?: boolean;
  error?: string;
}

export interface JudgeDecision {
  verdict: JudgeVerdict;
  summary: string;
  blockingIssues: string[];
  warnings: string[];
  fixesApplied?: string[];
}

export interface ReviewCheckSummaryItem {
  id: string;
  label: string;
  status: CheckStatus;
  note: string;
}

export interface PublicReviewMeta {
  tier: RiskTier;
  outcome: PipelineOutcome;
  statusLabel: "Checked" | "Fixed after checking" | "Couldn't verify" | "Direct";
  checks: ReviewCheckSummaryItem[];
  reviewersRun: Array<{
    name: "Safety Reviewer" | "Code Reviewer";
    status: "ok" | "issues" | "unavailable" | "skipped";
    issuesFound: number;
  }>;
  fixesApplied: string[];
  cautions: string[];
  repairRounds: number;
  elapsedMs: number;
  degradedNote?: string;
}

export interface ModelCallUsage {
  stage: string;
  model: string;
  durationMs: number;
  tokensIn: number;
  tokensOut: number;
  ok: boolean;
  error?: string;
}

export interface PipelineTrace {
  traceId: string;
  source: "chat" | "pdf_guide" | "studio" | "eval";
  createdAt: string;
  userId?: string | null;
  tier: RiskTier;
  triageReason: string;
  injectionDetected: boolean;
  outcome: PipelineOutcome;
  repairRounds: number;
  totalDurationMs: number;
  stageTimingsMs: Record<string, number>;
  deterministicReport: DeterministicReport;
  reviewerReports: ReviewerReport[];
  judgeDecision: JudgeDecision;
  modelsUsed: string[];
  calls: ModelCallUsage[];
  totalTokensIn: number;
  totalTokensOut: number;
  draftHash?: string;
  promptPreview: string;
}
