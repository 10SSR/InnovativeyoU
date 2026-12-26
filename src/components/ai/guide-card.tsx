"use client";

import { useState } from "react";
import Link from "next/link";
import {
  FileDown,
  Eye,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  X,
  Wrench,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import type { Guide } from "@/lib/guides/schema";
import { renderStepDiagramSvg } from "@/lib/guides/diagrams";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export interface GuideCardState {
  messageId: string;
  prompt: string;
  status: "generating" | "ready" | "error" | "signin_required";
  stageMessage?: string;
  guideId?: string;
  title?: string;
  downloadUrl?: string;
  warnings?: string[];
  blockers?: string[];
  error?: string;
  guide?: Guide;
  remainingToday?: number;
}

export function GuideCard({
  state,
  onRegenerate,
}: {
  state: GuideCardState;
  onRegenerate: () => void;
}) {
  const [previewOpen, setPreviewOpen] = useState(false);

  if (state.status === "generating") {
    return (
      <div
        data-testid="ai-guide-card"
        className="w-full rounded-xl border border-ai/30 bg-ai/10 p-3.5 text-xs space-y-2"
      >
        <div className="flex items-center gap-2 font-medium text-ai">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{state.stageMessage || "Preparing guide..."}</span>
        </div>
        <p className="text-muted">
          Generating structured steps, running safety checks, and drawing diagrams.
        </p>
      </div>
    );
  }

  if (state.status === "signin_required") {
    return (
      <div
        data-testid="ai-guide-card"
        className="w-full rounded-xl border border-ai/30 bg-ai/10 p-3.5 text-xs space-y-2.5"
      >
        <p className="font-medium text-text">Sign in to download guides</p>
        <p className="text-muted">
          PDF step-by-step guides with wiring diagrams are saved to your account.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/sign-in?next=/ai">
            <Button type="button" size="sm" variant="ai">
              Sign in
            </Button>
          </Link>
          <Link href="/sign-up">
            <Button type="button" size="sm" variant="outline">
              Create account
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div
        data-testid="ai-guide-card"
        className="w-full rounded-xl border border-danger/40 bg-danger/10 p-3.5 text-xs space-y-2"
      >
        <div className="flex items-start gap-2 text-danger font-medium">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{state.error || "Could not create PDF guide."}</span>
        </div>
        {state.blockers && state.blockers.length > 0 && (
          (() => {
            const extraBlockers = state.blockers.filter((b) => b !== state.error);
            if (extraBlockers.length === 0) return null;
            return (
              <ul className="list-disc pl-5 space-y-1 text-text">
                {extraBlockers.map((b, idx) => (
                  <li key={idx}>{b}</li>
                ))}
              </ul>
            );
          })()
        )}
        <div className="pt-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onRegenerate}
            data-testid="ai-guide-regenerate"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const customDesc =
    state.guide?.customPartsSuggested?.[0]?.description ||
    `Custom 3D-printed enclosure or mount for ${state.title || "this project"}`;

  return (
    <>
      <div
        data-testid="ai-guide-card"
        className="w-full rounded-xl border border-ai/30 bg-surface-2 p-3.5 text-xs space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant="ai">PDF Guide Ready</Badge>
              {state.remainingToday !== undefined && (
                <span className="text-[11px] text-muted">
                  {state.remainingToday} left today
                </span>
              )}
            </div>
            <h4 className="mt-1 font-heading text-sm font-bold text-text">
              {state.title}
            </h4>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={state.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={`${state.guideId || "guide"}.pdf`}
              data-testid="ai-guide-download"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-ai px-3 text-xs font-medium text-ai-fg hover:opacity-90"
            >
              <FileDown className="h-3.5 w-3.5" />
              Download PDF
            </a>
            {state.guide && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPreviewOpen(true)}
                data-testid="ai-guide-preview"
              >
                <Eye className="h-3.5 w-3.5" />
                Preview
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onRegenerate}
              data-testid="ai-guide-regenerate"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Regenerate
            </Button>
          </div>
        </div>

        {state.warnings && state.warnings.length > 0 && (
          <div className="rounded-lg border border-warning/30 bg-warning/10 p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 font-medium text-warning">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Warnings to verify</span>
            </div>
            <ul className="list-disc pl-4 space-y-0.5 text-text">
              {state.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
          <span className="text-[11px] text-muted">
            Need a custom enclosure, bracket, or 3D-printed mount?
          </span>
          <Link
            href={`/custom/new?type=3d-print&description=${encodeURIComponent(customDesc)}`}
            data-testid="guide-request-custom-part"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg px-2.5 py-1 text-[11px] font-medium text-text hover:border-primary"
          >
            <Wrench className="h-3 w-3" />
            Request a custom part
          </Link>
        </div>
      </div>

      {previewOpen && state.guide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${state.guide.title}`}
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <div>
                <h3 className="font-heading text-base font-bold text-text">
                  {state.guide.title}
                </h3>
                <p className="text-xs text-muted">
                  Difficulty: {state.guide.difficulty} &bull; Estimated time (estimate):{" "}
                  {state.guide.estimatedTime}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-text"
                aria-label="Close preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6 text-sm">
              <p className="text-text">{state.guide.summary}</p>

              <div className="space-y-2">
                <h4 className="font-heading text-sm font-bold text-text">Parts</h4>
                <ul className="space-y-1 text-xs">
                  {state.guide.parts.map((p, idx) => (
                    <li key={idx} className="flex items-center justify-between rounded-lg border border-border bg-bg px-3 py-1.5">
                      <span>
                        {p.qty}x {p.name} ({p.role})
                      </span>
                      <Badge variant={p.inCatalogue ? "default" : "muted"}>
                        {p.inCatalogue ? p.sku || "In catalogue" : "Not sold by us"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-4">
                <h4 className="font-heading text-sm font-bold text-text">Steps &amp; Diagrams</h4>
                {state.guide.steps.map((step) => {
                  const { svg } = renderStepDiagramSvg(state.guide!, step);
                  return (
                    <div
                      key={step.n}
                      className="rounded-xl border border-border bg-bg p-4 space-y-3"
                    >
                      <h5 className="font-heading font-bold text-ai">
                        Step {step.n}: {step.title}
                      </h5>
                      <ol className="list-decimal pl-5 space-y-1 text-xs text-text">
                        {step.instruction.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ol>
                      <div
                        className="overflow-x-auto rounded-lg border border-border bg-[var(--iyu-img-tile)] p-2"
                        dangerouslySetInnerHTML={{ __html: svg }}
                      />
                      <div className="flex items-start gap-2 rounded-lg bg-success/10 p-2.5 text-xs text-success">
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>
                          <strong>Check:</strong> {step.check}
                        </span>
                      </div>
                      {step.mistakes.length > 0 && (
                        <div className="rounded-lg bg-warning/10 p-2.5 text-xs space-y-1">
                          <strong className="text-warning">Common mistakes:</strong>
                          <ul className="list-disc pl-4 text-text">
                            {step.mistakes.map((m, i) => (
                              <li key={i}>
                                {m.mistake} &rarr; {m.fix}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {step.technique && (
                        <p className="text-xs text-ai">
                          <strong>Technique:</strong> {step.technique}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
