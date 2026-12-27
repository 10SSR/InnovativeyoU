"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Box, ChevronDown, ChevronRight, Sparkles, FolderOpen, ArrowRight } from "lucide-react";
import type { DesignSpec } from "@/lib/studio/spec-schema";
import type { CatalogueMatch } from "@/lib/studio/parts/types";
import type { StudioProjectDoc } from "@/lib/studio/storage";
import { SAMPLE_SPECS } from "@/lib/studio/samples";
import { CONCEPT_MODEL_LABEL } from "@/lib/studio/config";
import { StudioPartsTable } from "./parts-table";
import { StudioDrawingSheet } from "./drawing-sheet";
import { toast } from "@/components/ui/toast";

const PLANNER_STAGE_MESSAGES = [
  "Understanding your idea…",
  "Checking the layout…",
  "Building your concept…",
  "Finalising drawing & parts…",
];

interface ConceptStudioLandingProps {
  isAuthenticated: boolean;
  initialProjects: StudioProjectDoc[];
}

export function ConceptStudioLanding({
  isAuthenticated,
  initialProjects,
}: ConceptStudioLandingProps) {
  const router = useRouter();
  const [idea, setIdea] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingStageIdx, setLoadingStageIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [errorRefId, setErrorRefId] = useState<string | null>(null);
  const [needsMoreInfo, setNeedsMoreInfo] = useState<{
    reason: string;
    questions: string[];
  } | null>(null);
  const [draftSpec, setDraftSpec] = useState<DesignSpec | null>(null);
  const [fallbackUsed, setFallbackUsed] = useState(false);
  const [catalogueByKey, setCatalogueByKey] = useState<Record<string, CatalogueMatch | null>>({});
  const [showJson, setShowJson] = useState(false);

  const runPlanRequest = async (opts: { upgradeFromSpec?: boolean; overrideIdea?: string } = {}) => {
    const activeIdea = (opts.overrideIdea ?? idea).trim();
    if (activeIdea.length < 1) {
      setError("Please describe your project idea first.");
      setErrorRefId(null);
      return;
    }
    setLoading(true);
    setLoadingStageIdx(0);
    setError(null);
    setErrorRefId(null);
    setNeedsMoreInfo(null);
    const stageTimer = window.setInterval(() => {
      setLoadingStageIdx((idx) => Math.min(PLANNER_STAGE_MESSAGES.length - 1, idx + 1));
    }, 1800);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45_000);
    try {
      if (isAuthenticated && !opts.upgradeFromSpec) {
        const res = await fetch("/api/studio/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idea: activeIdea }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (data.needsMoreInfo && Array.isArray(data.questions)) {
          setNeedsMoreInfo({
            reason: data.reason || "Tell me what you'd like to build — here are three ideas:",
            questions: data.questions,
          });
          return;
        }
        if (!res.ok) {
          setError(data.error || "Could not reach the Studio service right now.");
          setErrorRefId(
            typeof data.referenceId === "string"
              ? data.referenceId
              : `REF-${Date.now().toString(36).toUpperCase()}`
          );
          return;
        }
        toast("Concept spec created!", { type: "success" });
        router.push(`/workspace/studio/${data.project.id}`);
        return;
      }

      const res = await fetch("/api/studio/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea: activeIdea,
          upgradeFromSpec: Boolean(opts.upgradeFromSpec && draftSpec),
          currentSpec: opts.upgradeFromSpec ? draftSpec : undefined,
        }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (data.needsMoreInfo && Array.isArray(data.questions)) {
        setNeedsMoreInfo({
          reason: data.reason || "Tell me what you'd like to build — here are three ideas:",
          questions: data.questions,
        });
        return;
      }
      if (!res.ok) {
        setError(data.error || "Could not reach the Studio service right now.");
        setErrorRefId(
          typeof data.referenceId === "string"
            ? data.referenceId
            : `REF-${Date.now().toString(36).toUpperCase()}`
        );
        return;
      }
      setDraftSpec(data.spec);
      setFallbackUsed(Boolean(data.fallbackUsed));
      setCatalogueByKey(data.catalogueByKey ?? {});
      if (opts.upgradeFromSpec) {
        toast("Updated concept with more detail!", { type: "success" });
      }
    } catch {
      const ref = `REF-${Date.now().toString(36).toUpperCase()}`;
      setError("Could not reach the Studio service right now. Check your connection and retry.");
      setErrorRefId(ref);
    } finally {
      window.clearInterval(stageTimer);
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    await runPlanRequest();
  };

  const handleUseSample = async (sample: DesignSpec) => {
    setError(null);
    setErrorRefId(null);
    setFallbackUsed(false);
    if (!isAuthenticated) {
      setDraftSpec(sample);
      setCatalogueByKey({});
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/studio/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spec: sample }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create sample project");
      router.push(`/workspace/studio/${data.project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted">
            <Box className="h-3.5 w-3.5" />
            3D Concept Studio
          </div>
          <h1 className="font-heading text-3xl font-bold tracking-tight">
            Describe it. Review the drawing. Build it in 3D.
          </h1>
          <p className="max-w-2xl text-sm text-muted">
            Turn a hardware project idea into a CAD-style multi-view drawing and parts list first.
            Approve the design spec, then generate an interactive 3D concept model.{" "}
            <span className="font-medium">{CONCEPT_MODEL_LABEL}</span>
          </p>
        </div>
        <Link
          href="/workspace"
          data-testid="studio-nav-back-workspace"
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2 text-xs font-medium hover:bg-muted/10"
        >
          Back to Workspace
        </Link>
      </div>

      <form
        onSubmit={handleGenerate}
        className="space-y-4 rounded-3xl border border-border bg-surface p-6"
        data-testid="studio-idea-form"
      >
        <label htmlFor="studio-idea-input" className="block text-sm font-semibold">
          What are you building?
        </label>
        <textarea
          id="studio-idea-input"
          data-testid="studio-idea-input"
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!loading) void runPlanRequest();
            }
          }}
          rows={3}
          maxLength={1200}
          placeholder="Example: Two-wheel obstacle-avoiding robot car with Arduino Uno, HC-SR04 ultrasonic sensor at the front, L298N motor driver, and 18650 battery holder."
          className="w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary"
        />

        {needsMoreInfo && (
          <div
            data-testid="studio-needs-more-info"
            className="space-y-2.5 rounded-2xl border border-border bg-background/60 px-4 py-3 text-xs"
          >
            <p className="font-medium text-foreground">{needsMoreInfo.reason}</p>
            <div className="flex flex-wrap gap-2">
              {needsMoreInfo.questions.map((q) => (
                <button
                  key={q}
                  type="button"
                  data-testid="studio-clarify-suggestion"
                  onClick={() => {
                    setIdea(q);
                    setNeedsMoreInfo(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5 text-left text-[11px] font-medium hover:border-primary/60"
                >
                  <Sparkles className="h-3 w-3 shrink-0" />
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            data-testid="studio-idea-error"
            className="space-y-2.5 rounded-xl border border-border bg-background px-4 py-3 text-xs text-muted"
          >
            <p className="text-foreground">{error}</p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-testid="studio-idea-retry"
                disabled={loading}
                onClick={() => runPlanRequest()}
                className="rounded-full bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-fg hover:opacity-90 disabled:opacity-50"
              >
                Retry
              </button>
              {errorRefId && (
                <span className="font-mono text-[11px] text-muted" data-testid="studio-error-ref">
                  Ref: {errorRefId}
                </span>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted">
            {loading
              ? PLANNER_STAGE_MESSAGES[loadingStageIdx]
              : isAuthenticated
                ? "Projects are saved with full version history."
                : "You can plan and inspect the drawing signed out. Sign in to save and build 3D models."}
          </div>
          <button
            type="submit"
            data-testid="studio-idea-submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-fg hover:opacity-90 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? PLANNER_STAGE_MESSAGES[loadingStageIdx] : "Generate concept spec"}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-muted">Try a sample concept</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {SAMPLE_SPECS.map((sample, idx) => (
            <button
              key={sample.title}
              type="button"
              data-testid={`studio-sample-${idx}`}
              disabled={loading}
              onClick={() => handleUseSample(sample)}
              className="flex flex-col items-start gap-1.5 rounded-2xl border border-border bg-surface p-4 text-left transition-colors hover:border-primary/60"
            >
              <span className="text-sm font-semibold">{sample.title}</span>
              <span className="text-xs text-muted line-clamp-2">{sample.summary}</span>
              <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary">
                Open sample <ArrowRight className="h-3 w-3" />
              </span>
            </button>
          ))}
        </div>
      </div>

      {draftSpec && (
        <div className="space-y-4 rounded-3xl border border-border bg-surface p-6" data-testid="studio-draft-preview">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold">{draftSpec.title}</h2>
              <p className="text-sm text-muted">{draftSpec.summary}</p>
            </div>
            <span className="rounded-full border border-border px-3 py-1 text-[11px] text-muted">
              {CONCEPT_MODEL_LABEL}
            </span>
          </div>

          <StudioDrawingSheet spec={draftSpec} version={1} />

          <StudioPartsTable spec={draftSpec} catalogueByKey={catalogueByKey} />

          {(draftSpec.assumptions.length > 0 || fallbackUsed) && (
            <div
              data-testid="studio-what-i-assumed"
              className="space-y-2.5 rounded-2xl border border-border bg-background/50 p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-foreground">What I assumed</div>
                <button
                  type="button"
                  data-testid="studio-make-detailed"
                  disabled={loading}
                  onClick={() =>
                    runPlanRequest({
                      upgradeFromSpec: true,
                      overrideIdea: idea.trim() || draftSpec.summary || draftSpec.title,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-[11px] font-medium text-foreground hover:border-primary/60 disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" />
                  Make it more detailed
                </button>
              </div>
              {draftSpec.assumptions.length > 0 && (
                <ul className="list-disc space-y-1 pl-4 text-muted">
                  {draftSpec.assumptions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {draftSpec.openQuestions.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-border p-4 text-xs">
              <div className="font-semibold">Optional ideas to refine</div>
              <div className="flex flex-wrap gap-2">
                {draftSpec.openQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      const nextIdea = `${(idea.trim() || draftSpec.title)} — ${q}`;
                      setIdea(nextIdea);
                      void runPlanRequest({ upgradeFromSpec: true, overrideIdea: nextIdea });
                    }}
                    className="rounded-full border border-border bg-surface px-3 py-1 text-[11px] hover:border-primary/60"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <button
              type="button"
              data-testid="studio-spec-toggle-json"
              onClick={() => setShowJson((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-foreground"
            >
              {showJson ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              Advanced: View raw spec JSON
            </button>
            {showJson && (
              <pre
                data-testid="studio-spec-json"
                className="mt-2 max-h-72 overflow-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px]"
              >
                {JSON.stringify(draftSpec, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}

      {isAuthenticated && initialProjects.length > 0 && (
        <div className="space-y-3" data-testid="studio-projects-list">
          <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-muted">
            <FolderOpen className="h-4 w-4" />
            Your Concept Studio projects
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {initialProjects.map((project) => (
              <Link
                key={project.id}
                href={`/workspace/studio/${project.id}`}
                data-testid={`studio-project-card-${project.id}`}
                className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-primary/60"
              >
                {project.thumbnailUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={project.thumbnailUrl}
                    alt={project.title}
                    className="h-32 w-full rounded-xl object-cover border border-border"
                  />
                )}
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-sm">{project.title}</span>
                  <span className="rounded-full border border-border px-2 py-0.5 text-[10px] uppercase text-muted">
                    {project.status}
                  </span>
                </div>
                <div className="text-xs text-muted">
                  v{project.currentVersion}
                  {project.approvedVersion ? ` · approved v${project.approvedVersion}` : ""}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
