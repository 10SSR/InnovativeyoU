import type { ProductElectrical } from "@/types/domain";

export type CompatVerdict = "verified" | "possible" | "needs_checking" | "incompatible";

export interface CompatComponentInput {
  id: string;
  slug: string;
  name: string;
  quantity: number;
  electrical: ProductElectrical | null;
}

export interface CompatCheckItem {
  id: string;
  rule: string;
  verdict: CompatVerdict;
  title: string;
  reason: string;
  numbers?: string;
  suggestedFix?: string;
  fixProductSlug?: string;
}

export interface CompatReport {
  overallVerdict: CompatVerdict;
  summary: string;
  totalTypicalCurrentMa: number;
  totalPeakCurrentMa: number;
  checks: CompatCheckItem[];
}
