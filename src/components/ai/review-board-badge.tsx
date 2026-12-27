"use client";

import { useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Loader2,
  Wrench,
  Clock,
} from "lucide-react";
import type { PublicReviewMeta, StageEvent } from "@/lib/review-board/types";

const STAGE_ORDER: Array<{ id: StageEvent["stage"]; label: string }> = [
  { id: "understanding", label: "Understanding" },
  { id: "drafting", label: "Drafting" },
  { id: "checking_wiring", label: "Checking wiring" },
  { id: "reviewing_safety", label: "Reviewing safety" },
  { id: "finalising", label: "Finalising" },
];

export function ReviewStageChips({ activeStage }: { activeStage: StageEvent | null }) {
  if (!activeStage) return null;
  const activeIdx = STAGE_ORDER.findIndex((s) => s.id === activeStage.stage);

  return (
    <div
      data-testid="review-stage-chips"
      className="flex flex-wrap items-center gap-1.5 py-1.5"
      role="status"
      aria-live="polite"
    >
      {STAGE_ORDER.map((st, idx) => {
        const isDone = activeIdx > idx;
        const isCurrent = activeIdx === idx;
        return (
          <span
            key={st.id}
            data-testid={`review-stage-${st.id}`}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
              isCurrent
                ? "border-ai/40 bg-ai/15 text-ai"
                : isDone
                  ? "border-success/30 bg-success/10 text-success"
                  : "border-border bg-surface-2 text-muted opacity-60"
            }`}
          >
            {isCurrent ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : isDone ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : null}
            {isCurrent ? activeStage.label : st.label}
          </span>
        );
      })}
    </div>
  );
}

export function ReviewBoardSummary({
  meta,
  onRetry,
}: {
  meta: PublicReviewMeta;
  onRetry?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  if (meta.tier === 0 && meta.outcome === "passed") {
    return null;
  }

  const isBlocked = meta.outcome === "blocked";
  const isFixed = meta.outcome === "fixed";
  const isDegraded = meta.outcome === "degraded";

  const toneClasses = isBlocked
    ? "border-danger/40 bg-danger/10 text-danger"
    : isFixed
      ? "border-ai/40 bg-ai/10 text-ai"
      : isDegraded
        ? "border-warning/40 bg-warning/10 text-warning"
        : "border-success/30 bg-success/10 text-success";

  return (
    <div
      data-testid="review-board-summary"
      className="mt-2.5 space-y-2 text-xs"
    >
      {/* Prominent Tier 3 Cautions */}
      {meta.cautions.length > 0 && (
        <div
          data-testid="review-tier3-cautions"
          className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-text space-y-1"
        >
          <div className="flex items-center gap-1.5 font-semibold text-warning">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>Important Cautions</span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
            {meta.cautions.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Status Row + Tap to Expand */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid="review-what-was-checked-toggle"
          onClick={() => setExpanded((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium hover:opacity-90 ${toneClasses}`}
        >
          {isBlocked ? (
            <ShieldAlert className="h-3.5 w-3.5" />
          ) : isFixed ? (
            <Wrench className="h-3.5 w-3.5" />
          ) : isDegraded ? (
            <AlertTriangle className="h-3.5 w-3.5" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
          <span>{meta.statusLabel}</span>
          <span className="opacity-75">&bull; What was checked</span>
          {expanded ? (
            <ChevronUp className="h-3 w-3" />
          ) : (
            <ChevronDown className="h-3 w-3" />
          )}
        </button>

        <div className="flex items-center gap-2 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {(meta.elapsedMs / 1000).toFixed(1)}s
          </span>
          {isBlocked && onRetry && (
            <button
              type="button"
              data-testid="review-retry-button"
              onClick={onRetry}
              className="rounded-lg border border-border bg-bg px-2 py-0.5 font-medium text-text hover:border-primary"
              title="Retry from saved checkpoint after automatic recovery exhausted"
            >
              Retry
            </button>
          )}
        </div>
      </div>

      {meta.degradedNote && (
        <p data-testid="review-degraded-note" className="text-[11px] text-warning">
          {meta.degradedNote}
        </p>
      )}

      {expanded && (
        <div
          data-testid="review-what-was-checked-panel"
          className="rounded-xl border border-border bg-surface-2 p-3 space-y-2.5 text-[11px] text-text"
        >
          {meta.fixesApplied.length > 0 && (
            <div className="space-y-1">
              <p className="font-semibold text-ai">Corrected before releasing:</p>
              <ul className="list-disc pl-4 space-y-0.5 text-muted">
                {meta.fixesApplied.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          )}

          {meta.checks.length > 0 && (
            <div className="space-y-1">
              <p className="font-semibold text-text">Automatic checks:</p>
              <ul className="space-y-1">
                {meta.checks.map((c) => (
                  <li key={c.id} className="flex items-start gap-2">
                    <span
                      className={`mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full ${
                        c.status === "pass"
                          ? "bg-success"
                          : c.status === "fail"
                            ? "bg-danger"
                            : c.status === "warn"
                              ? "bg-warning"
                              : "bg-muted"
                      }`}
                    />
                    <span>
                      <strong>{c.label}</strong> ({c.status}):{" "}
                      <span className="text-muted">{c.note}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {meta.reviewersRun.length > 0 && (
            <div className="border-t border-border/60 pt-2">
              <p className="font-semibold text-text mb-1">AI reviewers:</p>
              <div className="flex flex-wrap gap-2">
                {meta.reviewersRun.map((r) => (
                  <span
                    key={r.name}
                    className="rounded-md border border-border bg-bg px-2 py-0.5 text-muted"
                  >
                    {r.name}: {r.status}
                    {r.issuesFound > 0 ? ` (${r.issuesFound} noted)` : ""}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
