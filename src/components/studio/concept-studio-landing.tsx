"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Box, ChevronDown, ChevronRight, Sparkles, FolderOpen, ArrowRight } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useHistory } from "@/hooks/use-history";
import { HistoryPanel } from "@/components/history/history-panel";
import { conceptStudioAdapter } from "@/lib/history/adapters/concept-studio";
import { generateHistoryId } from "@/lib/history/sync";
import type { HistoryItemMeta } from "@/lib/history/types";
import { studioFetch, type StudioClientError } from "@/lib/studio/studio-client";
import type { DesignSpec } from "@/lib/studio/spec-schema";
import type { CatalogueMatch } from "@/lib/studio/parts/types";
import type { StudioProjectDoc } from "@/lib/studio/storage";
import { SAMPLE_SPECS } from "@/lib/studio/samples";
import { CONCEPT_MODEL_LABEL } from "@/lib/studio/config";
import { StudioPartsTable } from "./parts-table";
import { StudioDrawingSheet } from "./drawing-sheet";
import { StudioBuildProgressCard } from "./studio-build-progress-card";
import { StudioTemplateGallery } from "./studio-template-gallery";
import { StudioViewerErrorBoundary } from "./viewer-error-boundary";
import { toast } from "@/components/ui/toast";

const Studio3DViewer = dynamic(
  () => import("./studio-3d-viewer").then((m) => m.Studio3DViewer),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[520px] items-center justify-center rounded-2xl border border-border bg-surface text-xs text-muted">
        Loading 3D studio…
      </div>
    ),
  }
);

const DRAFT_IDEA_STORAGE_KEY = "iyou_studio_draft_idea";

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
  const { user: clientUser, loading: authLoading } = useAuth();
  const studioHistory = useHistory({ tool: "concept-studio" });
  const ideaInputRef = useRef<HTMLTextAreaElement>(null);
  const ideaDirtyRef = useRef(false);
  const effectiveAuthenticated = authLoading ? isAuthenticated : Boolean(clientUser || isAuthenticated);
  const [idea, setIdea] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingStageIdx, setLoadingStageIdx] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<StudioClientError | null>(null);
  const [needsMoreInfo, setNeedsMoreInfo] = useState<{
    reason: string;
    questions: string[];
  } | null>(null);
  const [draftSpec, setDraftSpec] = useState<DesignSpec | null>(null);
  const [fallbackUsed, setFallbackUsed] = useState(false);
  const [catalogueByKey, setCatalogueByKey] = useState<Record<string, CatalogueMatch | null>>({});
  const [showJson, setShowJson] = useState(false);
  const [previewNonce, setPreviewNonce] = useState(0);

  // Persist user's typed idea across errors and reloads without clobbering active typing
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active || ideaDirtyRef.current) return;
      try {
        const saved = window.localStorage.getItem(DRAFT_IDEA_STORAGE_KEY);
        if (saved && saved.trim() && !ideaDirtyRef.current) setIdea(saved);
      } catch {
        // ignore storage access issues
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      if (idea) window.localStorage.setItem(DRAFT_IDEA_STORAGE_KEY, idea);
      else window.localStorage.removeItem(DRAFT_IDEA_STORAGE_KEY);
    } catch {
      // ignore storage access issues
    }
  }, [idea]);

  const getIdToken = clientUser
    ? (forceRefresh?: boolean) => clientUser.getIdToken(Boolean(forceRefresh))
    : undefined;

  const runPlanRequest = async (opts: { upgradeFromSpec?: boolean; overrideIdea?: string } = {}) => {
    const activeIdea = (opts.overrideIdea ?? (idea || ideaInputRef.current?.value || "")).trim();
    if (activeIdea && !idea) {
      ideaDirtyRef.current = true;
      setIdea(activeIdea);
    }
    if (activeIdea.length < 1) {
      setErrorState({
        kind: "client_error",
        message: "Please describe your project idea first.",
        referenceId: `REF-${Date.now().toString(36).toUpperCase()}`,
      });
      return;
    }
    setLoading(true);
    setLoadingStageIdx(0);
    setStatusMessage(null);
    setErrorState(null);
    setNeedsMoreInfo(null);
    const stageTimer = window.setInterval(() => {
      setLoadingStageIdx((idx) => Math.min(PLANNER_STAGE_MESSAGES.length - 1, idx + 1));
    }, 1800);

    try {
      if (effectiveAuthenticated && !opts.upgradeFromSpec) {
        const result = await studioFetch<{
          needsMoreInfo?: boolean;
          reason?: string;
          questions?: string[];
          project?: StudioProjectDoc;
          version?: import("@/lib/studio/storage").StudioVersionDoc;
          saved?: boolean;
          saveWarning?: string;
          spec?: DesignSpec;
          fallbackUsed?: boolean;
          catalogueByKey?: Record<string, CatalogueMatch | null>;
        }>("/api/studio/projects", {
          method: "POST",
          body: { idea: activeIdea },
          getIdToken,
          onStatus: setStatusMessage,
        });

        if (result.data?.needsMoreInfo && Array.isArray(result.data.questions)) {
          setNeedsMoreInfo({
            reason: result.data.reason || "Tell me what you'd like to build — here are three ideas:",
            questions: result.data.questions,
          });
          return;
        }
        if (result.ok && result.data?.project?.id) {
          if (result.data.version) {
            try {
              window.sessionStorage.setItem(
                `iyou_studio_proj:${result.data.project.id}`,
                JSON.stringify({
                  project: result.data.project,
                  version: result.data.version,
                  catalogueByKey: result.data.catalogueByKey ?? {},
                })
              );
            } catch {
              // non-fatal
            }
          }
          toast("Concept spec created!", { type: "success" });
          router.push(`/workspace/studio/${result.data.project.id}`);
          return;
        }
        if (result.ok && result.data?.spec) {
          setDraftSpec(result.data.spec);
          setFallbackUsed(Boolean(result.data.fallbackUsed));
          setCatalogueByKey(result.data.catalogueByKey ?? {});
          toast(
            result.data.saveWarning ||
              "Concept ready! Preview shown (cloud save temporarily unavailable).",
            { type: "info" }
          );
          return;
        }

        // If saving to account failed (401 stale token or Firestore quota 5xx),
        // fall back seamlessly to preview mode so the user ALWAYS gets their design!
        setStatusMessage("Generating your concept preview…");
        const fallbackResult = await studioFetch<{
          needsMoreInfo?: boolean;
          reason?: string;
          questions?: string[];
          spec?: DesignSpec;
          fallbackUsed?: boolean;
          catalogueByKey?: Record<string, CatalogueMatch | null>;
        }>("/api/studio/plan", {
          method: "POST",
          body: { idea: activeIdea },
          onStatus: setStatusMessage,
        });
        if (fallbackResult.data?.needsMoreInfo && Array.isArray(fallbackResult.data.questions)) {
          setNeedsMoreInfo({
            reason:
              fallbackResult.data.reason || "Tell me what you'd like to build — here are three ideas:",
            questions: fallbackResult.data.questions,
          });
          return;
        }
        if (fallbackResult.ok && fallbackResult.data?.spec) {
          setDraftSpec(fallbackResult.data.spec);
          setFallbackUsed(Boolean(fallbackResult.data.fallbackUsed));
          setCatalogueByKey(fallbackResult.data.catalogueByKey ?? {});
          toast(
            result.status === 401
              ? "Concept ready! Preview shown (couldn't verify session to save)."
              : "Concept ready! Preview shown (cloud save temporarily unavailable).",
            { type: "info" }
          );
          return;
        }

        setErrorState(
          fallbackResult.error ??
            result.error ?? {
              kind: "server_error",
              message: "Something went wrong on our side.",
              referenceId: `REF-${Date.now().toString(36).toUpperCase()}`,
            }
        );
        return;
      }

      const result = await studioFetch<{
        needsMoreInfo?: boolean;
        reason?: string;
        questions?: string[];
        spec?: DesignSpec;
        changed?: boolean;
        noFurtherImprovements?: boolean;
        summary?: string;
        fallbackUsed?: boolean;
        catalogueByKey?: Record<string, CatalogueMatch | null>;
      }>("/api/studio/plan", {
        method: "POST",
        body: {
          idea: activeIdea,
          upgradeFromSpec: Boolean(opts.upgradeFromSpec && draftSpec),
          currentSpec: opts.upgradeFromSpec ? draftSpec : undefined,
        },
        getIdToken,
        onStatus: setStatusMessage,
      });

      if (result.data?.needsMoreInfo && Array.isArray(result.data.questions)) {
        setNeedsMoreInfo({
          reason: result.data.reason || "Tell me what you'd like to build — here are three ideas:",
          questions: result.data.questions,
        });
        return;
      }
      if (!result.ok || !result.data?.spec) {
        setErrorState(
          result.error ?? {
            kind: "server_error",
            message: "Something went wrong on our side.",
            referenceId: `REF-${Date.now().toString(36).toUpperCase()}`,
          }
        );
        return;
      }
      setDraftSpec(result.data.spec);
      setFallbackUsed(Boolean(result.data.fallbackUsed));
      setCatalogueByKey(result.data.catalogueByKey ?? {});
      if (opts.upgradeFromSpec) {
        if (result.data.noFurtherImprovements) {
          toast("No further improvements found", { type: "info" });
          return;
        }
        toast(result.data.summary || "Enhanced concept with realistic detail!", { type: "success" });
        return;
      }
      const localId = generateHistoryId("cs");
      const now = new Date().toISOString();
      const localProject: StudioProjectDoc = {
        id: localId,
        ownerUid: clientUser?.uid ?? "guest",
        title: result.data.spec.title,
        status: "draft",
        currentVersion: 1,
        approvedVersion: null,
        thumbnailUrl: null,
        createdAt: now,
        updatedAt: now,
      };
      const localVersion = {
        version: 1,
        spec: result.data.spec,
        changeNote: "Initial concept spec",
        createdBy: "planner" as const,
        createdAt: now,
      };
      const histState = {
        project: localProject,
        versions: [localVersion],
        activeVersionNum: 1,
        mainMode: "drawing" as const,
        leftTab: "parts" as const,
        mobileTab: "drawing" as const,
        selectedVariant: result.data.spec.variant ?? null,
      };
      const saveRes = await studioHistory.saveNow({
        id: localId,
        title: conceptStudioAdapter.makeTitle(histState),
        summary: conceptStudioAdapter.makeSummary?.(histState) ?? "",
        thumbnail: conceptStudioAdapter.makeThumbnail?.(histState) ?? null,
        schemaVersion: conceptStudioAdapter.schemaVersion,
        payload: conceptStudioAdapter.serialize(histState),
      });
      if (!saveRes.ok && saveRes.message) {
        toast(saveRes.message, { type: "warning" });
      }
      if (opts.upgradeFromSpec) {
        toast("Updated concept with more detail!", { type: "success" });
      }
    } finally {
      window.clearInterval(stageTimer);
      setStatusMessage(null);
      setLoading(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    await runPlanRequest();
  };

  const handleUseSample = async (sample: DesignSpec) => {
    setErrorState(null);
    setFallbackUsed(false);
    if (!effectiveAuthenticated) {
      setDraftSpec(sample);
      setCatalogueByKey({});
      return;
    }
    setLoading(true);
    try {
      const result = await studioFetch<{ project?: { id: string } }>("/api/studio/projects", {
        method: "POST",
        body: { spec: sample },
        getIdToken,
        onStatus: setStatusMessage,
      });
      if (!result.ok || !result.data?.project?.id) {
        setErrorState(
          result.error ?? {
            kind: "server_error",
            message: "Could not load sample project.",
            referenceId: `REF-${Date.now().toString(36).toUpperCase()}`,
          }
        );
        return;
      }
      router.push(`/workspace/studio/${result.data.project.id}`);
    } finally {
      setStatusMessage(null);
      setLoading(false);
    }
  };

  const handleSelectHistoryItem = async (item: HistoryItemMeta) => {
    const opened = await studioHistory.openItem(item.id);
    if (opened) {
      const migrated = conceptStudioAdapter.migrate(
        opened.payload.data,
        opened.payload.schemaVersion
      );
      if (effectiveAuthenticated && !migrated.project.ownerUid.startsWith("guest")) {
        try {
          window.sessionStorage.setItem(
            `iyou_studio_proj:${item.id}`,
            JSON.stringify({
              project: migrated.project,
              version: migrated.versions[0],
              versions: migrated.versions,
              activeVersionNum: migrated.activeVersionNum,
              mainMode: migrated.mainMode,
              leftTab: migrated.leftTab,
              mobileTab: migrated.mobileTab,
              catalogueByKey: {},
            })
          );
        } catch {
          // non-fatal
        }
        router.push(
          `/workspace/studio/${encodeURIComponent(item.id)}${migrated.mainMode === "3d" ? "?view=3d" : ""}`
        );
        return;
      }
      const activeSpec =
        migrated.versions.find((v) => v.version === migrated.activeVersionNum)?.spec ??
        migrated.versions[0]?.spec;
      if (activeSpec) {
        setDraftSpec(activeSpec);
        setIdea(activeSpec.title);
        return;
      }
    }
    router.push(`/workspace/studio/${encodeURIComponent(item.id)}`);
  };

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:items-start">
      <HistoryPanel
        tool="concept-studio"
        items={studioHistory.items}
        activeId={null}
        loading={studioHistory.loading}
        errorRetrying={studioHistory.errorRetrying}
        offlineFallback={studioHistory.offlineFallback}
        saveStatus={studioHistory.saveStatus}
        isGuest={studioHistory.isGuest}
        activeCount={studioHistory.activeCount}
        maxItems={studioHistory.maxItems}
        limitMessage={studioHistory.limitMessage}
        onSelect={(item) => void handleSelectHistoryItem(item)}
        onNew={() => {
          setDraftSpec(null);
          setErrorState(null);
          setIdea("");
          ideaInputRef.current?.focus();
        }}
        onRename={studioHistory.rename}
        onTogglePin={studioHistory.togglePin}
        onDuplicate={studioHistory.duplicate}
        onDelete={studioHistory.softDelete}
        onRestore={studioHistory.restore}
        onHardDelete={studioHistory.hardDelete}
        onRetry={() => void studioHistory.refresh()}
        className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-120px)]"
      />
      <div className="min-w-0 flex-1 space-y-8">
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
          ref={ideaInputRef}
          id="studio-idea-input"
          data-testid="studio-idea-input"
          value={idea}
          onChange={(e) => {
            ideaDirtyRef.current = true;
            setIdea(e.target.value);
          }}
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
                    ideaDirtyRef.current = true;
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

        {errorState && (
          <div
            role="alert"
            data-testid="studio-idea-error"
            data-error-kind={errorState.kind}
            className="space-y-2.5 rounded-xl border border-border bg-background px-4 py-3 text-xs text-muted"
          >
            <p className="text-foreground">{errorState.message}</p>
            <div className="flex flex-wrap items-center gap-3">
              {errorState.kind === "auth_expired" ? (
                <Link
                  href="/sign-in?next=/workspace/studio"
                  data-testid="studio-error-signin"
                  className="rounded-full bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-fg hover:opacity-90"
                >
                  Sign in
                </Link>
              ) : (
                <button
                  type="button"
                  data-testid="studio-idea-retry"
                  disabled={loading}
                  onClick={() => runPlanRequest()}
                  className="rounded-full bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-fg hover:opacity-90 disabled:opacity-50"
                >
                  Retry
                </button>
              )}
              <span className="font-mono text-[11px] text-muted" data-testid="studio-error-ref">
                Ref: {errorState.referenceId}
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted" data-testid="studio-auth-status">
            {loading ? (
              statusMessage ?? PLANNER_STAGE_MESSAGES[loadingStageIdx]
            ) : authLoading ? (
              <span
                data-testid="studio-auth-skeleton"
                className="inline-block h-3.5 w-56 animate-pulse rounded bg-muted/20 align-middle"
              />
            ) : effectiveAuthenticated ? (
              "Signed in — projects are saved with full version history."
            ) : (
              "You can plan and inspect the drawing signed out. Sign in to save and build 3D models."
            )}
          </div>
          <button
            type="submit"
            data-testid="studio-idea-submit"
          data-feature-id="studio.landing.submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-fg hover:opacity-90 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading
              ? (statusMessage ?? PLANNER_STAGE_MESSAGES[loadingStageIdx])
              : "Generate concept spec"}
          </button>
        </div>

        {loading && (
          <StudioBuildProgressCard
            stageIdx={loadingStageIdx}
            ideaLabel={idea.trim()}
            customMessage={statusMessage}
          />
        )}
      </form>

      <StudioTemplateGallery
        disabled={loading}
        onSelectTemplate={(prompt) => {
          ideaDirtyRef.current = true;
          setIdea(prompt);
          void runPlanRequest({ overrideIdea: prompt });
        }}
      />

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-muted">Quick instant samples (no API wait)</h2>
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
            <div className="space-y-1">
              <h2 className="text-xl font-bold">{draftSpec.title}</h2>
              {draftSpec.provenance &&
                (draftSpec.provenance.rung === "archetype" ||
                  draftSpec.provenance.rung === "generic") && (
                  <p
                    data-testid="studio-honest-rung-note"
                    className="text-xs text-muted"
                  >
                    Starter shapes — the custom design wasn&apos;t available this time.
                  </p>
                )}
              <p className="text-sm text-muted">{draftSpec.summary}</p>
              {process.env.NODE_ENV !== "production" && draftSpec.provenance && (
                <div
                  data-testid="studio-provenance-badge"
                  className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-[10px] text-muted"
                >
                  <span>rung:{draftSpec.provenance.rung}</span>
                  <span>·</span>
                  <span>{draftSpec.provenance.model}</span>
                  <span>·</span>
                  <span>attempts:{draftSpec.provenance.attempts}</span>
                  {draftSpec.variant && (
                    <>
                      <span>·</span>
                      <span>{draftSpec.variant}</span>
                    </>
                  )}
                  {draftSpec.provenance.reasons.length > 0 && (
                    <>
                      <span>·</span>
                      <span>{draftSpec.provenance.reasons.join(",")}</span>
                    </>
                  )}
                </div>
              )}
            </div>
            <span className="rounded-full border border-border px-3 py-1 text-[11px] text-muted">
              {CONCEPT_MODEL_LABEL}
            </span>
          </div>

          <StudioViewerErrorBoundary
            resetKey={`${draftSpec.title}-${previewNonce}`}
            onBackToDrawing={() => {
              document
                .querySelector('[data-testid="studio-drawing-panel"]')
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            onRebuild={() => setPreviewNonce((n) => n + 1)}
          >
            <Studio3DViewer
              spec={draftSpec}
              catalogueByKey={catalogueByKey}
              initialDisplayMode="shaded"
              initialLabelMode="selected"
              rebuildNonce={previewNonce}
            />
          </StudioViewerErrorBoundary>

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
          data-feature-id="studio.landing.make-detailed"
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
          data-feature-id="studio.landing.raw-json"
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
    </div>
  );
}
