"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  History,
  MessageSquare,
  Pencil,
  Redo2,
  RotateCcw,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
  XCircle,
} from "lucide-react";
import type { SpecDiffSummary } from "@/lib/studio/spec-schema";
import type { CatalogueMatch } from "@/lib/studio/parts/types";
import type {
  StudioBuildDoc,
  StudioProjectDoc,
  StudioVersionDoc,
} from "@/lib/studio/storage";
import { useCartStore } from "@/stores/cart-store";
import { toast } from "@/components/ui/toast";
import {
  detectArchetypeFromIdea,
  generateArchetypeSpec,
  getDefaultParams,
  type ArchetypeId,
} from "@/lib/studio/archetypes";
import type { DirectSceneCheckReport } from "@/lib/studio/direct-assembler";
import { StudioDrawingSheet } from "./drawing-sheet";
import { StudioPartsTable, aggregateSpecParts } from "./parts-table";
import { StudioViewerErrorBoundary } from "./viewer-error-boundary";
import { ArchetypeParamsPanel, AssemblyTreePanel } from "./archetype-params-panel";
import { StudioBuildStepsPanel } from "./studio-build-steps-panel";
import { WiringPanel } from "./wiring-panel";
import { buildCheckedNetlist } from "@/lib/studio/electronics";
import { HistoryPanel } from "@/components/history/history-panel";
import { useHistory } from "@/hooks/use-history";
import {
  conceptStudioAdapter,
  type ConceptStudioHistoryState,
  type ConceptStudioViewState,
} from "@/lib/history/adapters/concept-studio";
import type { LabelMode } from "@/lib/studio/explode";
import { getEnhanceSuggestionsForFamily } from "@/lib/studio/variants/extras";
import type { HistoryItemMeta } from "@/lib/history/types";

const Studio3DViewer = dynamic(
  () => import("./studio-3d-viewer").then((m) => m.Studio3DViewer),
  { ssr: false, loading: () => <div className="h-[500px] rounded-2xl border border-border bg-surface animate-pulse" /> }
);

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  diff?: SpecDiffSummary;
}

type BuildStepKey = "preparing" | "building" | "checking" | "finishing" | "done" | "failed";

interface StudioProjectClientProps {
  initialProject: StudioProjectDoc;
  initialVersions: StudioVersionDoc[];
  initialBuilds: StudioBuildDoc[];
  initialCatalogueByKey: Record<string, CatalogueMatch | null>;
  isAdmin?: boolean;
  initialTabState?: {
    activeVersionNum?: number;
    mainMode?: "drawing" | "3d";
    leftTab?: "parts" | "tree" | "params";
    mobileTab?: "drawing" | "parts" | "chat" | "3d";
    viewState?: ConceptStudioViewState;
  };
}

export function StudioProjectClient({
  initialProject,
  initialVersions,
  initialBuilds,
  initialCatalogueByKey,
  isAdmin = false,
  initialTabState,
}: StudioProjectClientProps) {
  const router = useRouter();
  const studioHistory = useHistory({ tool: "concept-studio" });
  const [project, setProject] = useState<StudioProjectDoc>(initialProject);
  const [versions, setVersions] = useState<StudioVersionDoc[]>(initialVersions);
  const [catalogueByKey, setCatalogueByKey] =
    useState<Record<string, CatalogueMatch | null>>(initialCatalogueByKey);
  const [activeVersionNum, setActiveVersionNum] = useState<number>(
    initialTabState?.activeVersionNum ??
      initialVersions[0]?.version ??
      initialProject.currentVersion
  );
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [hiddenPartIds, setHiddenPartIds] = useState<Set<string>>(
    () => new Set(initialTabState?.viewState?.hiddenPartIds ?? [])
  );
  const [hidePast, setHidePast] = useState<string[][]>([]);
  const [hideFuture, setHideFuture] = useState<string[][]>([]);
  const [viewXRay, setViewXRay] = useState<boolean>(Boolean(initialTabState?.viewState?.xRay));
  const [viewLabelMode, setViewLabelMode] = useState<LabelMode | undefined>(
    initialTabState?.viewState?.labelMode
  );
  const [isolatedPartId, setIsolatedPartId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<"parts" | "tree" | "params">(
    initialTabState?.leftTab ?? "parts"
  );
  const [mainMode, setMainMode] = useState<"drawing" | "3d">(() => {
    if (initialTabState?.mainMode) return initialTabState.mainMode;
    if (typeof window !== "undefined") {
      const view = new URLSearchParams(window.location.search).get("view");
      if (view === "3d") return "3d";
    }
    return "drawing";
  });
  const [workbenchTab, setWorkbenchTab] = useState<"main" | "wiring" | "steps" | "parts">("main");
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"drawing" | "parts" | "chat" | "3d">(() => {
    if (initialTabState?.mobileTab) return initialTabState.mobileTab;
    if (typeof window !== "undefined") {
      const view = new URLSearchParams(window.location.search).get("view");
      if (view === "3d") return "3d";
    }
    return "drawing";
  });
  const [sceneReport, setSceneReport] = useState<DirectSceneCheckReport | null>(null);
  const [rebuildNonce, setRebuildNonce] = useState(0);
  const [archetypeId, setArchetypeId] = useState<ArchetypeId>(() =>
    detectArchetypeFromIdea(initialProject.title)
  );
  const [archParams, setArchParams] = useState<Record<string, number>>(() =>
    getDefaultParams(detectArchetypeFromIdea(initialProject.title))
  );
  const [showHistory, setShowHistory] = useState(false);

  const switchViewMode = (mode: "drawing" | "3d") => {
    setMainMode(mode);
    setWorkbenchTab("main");
    setMobileTab(mode === "3d" ? "3d" : "drawing");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("view", mode === "3d" ? "3d" : "2d");
      window.history.replaceState({}, "", url.toString());
    }
  };

  const commitHiddenPartIds = (nextIds: Iterable<string>) => {
    const prevSnapshot = Array.from(hiddenPartIds);
    const nextSet = new Set(nextIds);
    const nextSnapshot = Array.from(nextSet);
    if (
      prevSnapshot.length === nextSnapshot.length &&
      prevSnapshot.every((id) => nextSet.has(id))
    ) {
      return;
    }
    setHidePast((p) => [...p.slice(-49), prevSnapshot]);
    setHideFuture([]);
    setHiddenPartIds(nextSet);
  };

  const handleToggleHidePart = (partId: string) => {
    const next = new Set(hiddenPartIds);
    if (next.has(partId)) next.delete(partId);
    else next.add(partId);
    commitHiddenPartIds(next);
  };

  const handleSetHiddenPartIds = (ids: string[]) => {
    commitHiddenPartIds(ids);
  };

  const handleUndoHide = () => {
    setHidePast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1]!;
      setHideFuture((f) => [Array.from(hiddenPartIds), ...f.slice(0, 49)]);
      setHiddenPartIds(new Set(previous));
      return past.slice(0, -1);
    });
  };

  const handleRedoHide = () => {
    setHideFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0]!;
      setHidePast((p) => [...p.slice(-49), Array.from(hiddenPartIds)]);
      setHiddenPartIds(new Set(next));
      return future.slice(1);
    });
  };

  const handleShowAllHidden = () => {
    setIsolatedPartId(null);
    commitHiddenPartIds([]);
  };

  const handleToggleIsolatePart = (partId: string) => {
    setIsolatedPartId((prev) => (prev === partId ? null : partId));
  };

  const handleParamChange = (
    key: string,
    value: number,
    label: string,
    prevValue: number,
    unit: string
  ) => {
    const nextParams = { ...archParams, [key]: value };
    setArchParams(nextParams);
    const generated = generateArchetypeSpec(archetypeId, nextParams, {
      title: project.title,
    });
    const maxVer = versions.reduce((m, v) => Math.max(m, v.version), 0);
    const nextVerNum = maxVer + 1;
    const localVer: StudioVersionDoc = {
      version: nextVerNum,
      spec: generated.spec,
      changeNote: `Changed ${label.toLowerCase()} from ${prevValue} to ${value} ${unit}`,
      createdBy: "user",
      createdAt: new Date().toISOString(),
    };
    setVersions((prev) => [localVer, ...prev]);
    setActiveVersionNum(nextVerNum);
    setRebuildNonce((n) => n + 1);
  };

  const handleSelectArchetype = (nextArch: ArchetypeId) => {
    setArchetypeId(nextArch);
    const defaults = getDefaultParams(nextArch);
    setArchParams(defaults);
    const generated = generateArchetypeSpec(nextArch, defaults);
    const maxVer = versions.reduce((m, v) => Math.max(m, v.version), 0);
    const nextVerNum = maxVer + 1;
    const localVer: StudioVersionDoc = {
      version: nextVerNum,
      spec: generated.spec,
      changeNote: `Applied ${nextArch} archetype template`,
      createdBy: "user",
      createdAt: new Date().toISOString(),
    };
    setVersions((prev) => [localVer, ...prev]);
    setActiveVersionNum(nextVerNum);
    setRebuildNonce((n) => n + 1);
  };

  const [chatInput, setChatInput] = useState("");
  const [chatLog, setChatLog] = useState<ChatEntry[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Review the Drawing, Parts list, or 3D tab. Tell me what to change, or use Enhance with AI to add realistic family-appropriate details.",
    },
  ]);
  const [revising, setRevising] = useState(false);
  const [building, setBuilding] = useState(false);
  const [buildStep, setBuildStep] = useState<BuildStepKey | null>(null);
  const [buildAttempt, setBuildAttempt] = useState(0);
  const [builtCode, setBuiltCode] = useState<string | null>(
    initialBuilds[0]?.finalCode ?? null
  );
  const [isPartialBuild, setIsPartialBuild] = useState(
    initialBuilds[0]?.status === "partial"
  );
  const [buildFailure, setBuildFailure] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(initialProject.title);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [enhanceOpen, setEnhanceOpen] = useState(false);
  const [enhanceFocus, setEnhanceFocus] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(
    initialProject.thumbnailUrl ?? null
  );
  const [sharing, setSharing] = useState(false);

  const cancelBuildRef = useRef(false);
  const addItem = useCartStore((s) => s.addItem);

  const sortedVersionsDesc = useMemo(
    () => [...versions].sort((a, b) => b.version - a.version),
    [versions]
  );
  const activeVersionDoc = useMemo(
    () => sortedVersionsDesc.find((v) => v.version === activeVersionNum) ?? sortedVersionsDesc[0],
    [sortedVersionsDesc, activeVersionNum]
  );
  const activeIdx = sortedVersionsDesc.findIndex((v) => v.version === activeVersionDoc?.version);
  const canUndo = activeIdx >= 0 && activeIdx < sortedVersionsDesc.length - 1;
  const canRedo = activeIdx > 0;
  const isApproved =
    activeVersionDoc != null && project.approvedVersion === activeVersionDoc.version;

  const handleAddToCart = (match: CatalogueMatch, qty: number) => {
    addItem(
      {
        productId: match.productId,
        slug: match.slug,
        name: match.name,
        sku: match.sku,
        pricePaise: match.pricePaise,
        mrpPaise: match.mrpPaise,
        gstRate: match.gstRate,
        imageUrl: match.imageUrl,
        stockQty: match.stockQty,
      },
      qty
    );
    toast(`Added ${match.name} to cart`, { type: "success" });
  };

  const handleAddAllToCart = () => {
    if (!activeVersionDoc) return;
    const rows = aggregateSpecParts(activeVersionDoc.spec, catalogueByKey);
    let addedCount = 0;
    for (const row of rows) {
      if (row.catalogue && row.catalogue.stockQty > 0) {
        handleAddToCart(row.catalogue, row.qty);
        addedCount += 1;
      }
    }
    if (addedCount > 0) {
      toast(`Added ${addedCount} available part line(s) to cart`, { type: "success" });
    }
  };

  const safeReadJson = async <T = Record<string, unknown>>(res: Response): Promise<T | null> => {
    try {
      const txt = await res.text();
      if (!txt.trim()) return null;
      return JSON.parse(txt) as T;
    } catch {
      return null;
    }
  };

  const sendRevision = async (message: string, upgradeFromSpec = false) => {
    if (!activeVersionDoc || revising || enhancing) return;
    if (upgradeFromSpec) setEnhancing(true);
    setRevising(true);
    setError(null);
    setErrorDetails(null);
    const focusTrimmed = upgradeFromSpec ? message.trim() : "";
    const labelText = upgradeFromSpec
      ? focusTrimmed
        ? `Enhance with AI — ${focusTrimmed}`
        : "Enhance with AI — add realistic family-appropriate detail"
      : message.trim();
    setChatLog((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", text: labelText }]);
    setChatInput("");
    if (upgradeFromSpec) setEnhanceOpen(false);

    try {
      const res = await fetch(`/api/studio/projects/${project.id}/revise`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: upgradeFromSpec ? undefined : labelText,
          upgradeFromSpec,
          enhanceFocus: focusTrimmed || undefined,
          baseVersion: activeVersionDoc.version,
        }),
      });
      let data = (await safeReadJson<{
        needsMoreInfo?: boolean;
        reason?: string;
        questions?: string[];
        changed?: boolean;
        noFurtherImprovements?: boolean;
        cannotDoReason?: string;
        summary?: string;
        error?: string;
        details?: string;
        version?: StudioVersionDoc | null;
        catalogueByKey?: Record<string, CatalogueMatch | null>;
        diff?: SpecDiffSummary;
      }>(res)) ?? {};

      // Graceful fallback to stateless /api/studio/plan edit engine for local/session/offline projects
      if (!res.ok && (res.status === 401 || res.status === 404 || res.status >= 500)) {
        const planRes = await fetch("/api/studio/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idea: project.title || activeVersionDoc.spec.summary || "hardware concept",
            upgradeFromSpec,
            enhanceFocus: focusTrimmed || undefined,
            revisionMessage: upgradeFromSpec ? undefined : labelText,
            currentSpec: activeVersionDoc.spec,
          }),
        });
        const planData = await safeReadJson<{
          spec?: StudioVersionDoc["spec"];
          catalogueByKey?: Record<string, CatalogueMatch | null>;
          changed?: boolean;
          noFurtherImprovements?: boolean;
          cannotDoReason?: string;
          summary?: string;
          diff?: SpecDiffSummary;
          error?: string;
        }>(planRes);
        if (planRes.ok && planData?.spec) {
          const maxVer = versions.reduce((m, v) => Math.max(m, v.version), 0);
          const localVer: StudioVersionDoc | null = planData.changed
            ? {
                version: maxVer + 1,
                spec: planData.spec,
                changeNote: upgradeFromSpec
                  ? `Enhanced: ${planData.summary || "added detail"}`.slice(0, 120)
                  : labelText.slice(0, 120),
                createdBy: "planner",
                createdAt: new Date().toISOString(),
              }
            : null;
          data = {
            version: localVer,
            changed: Boolean(planData.changed),
            noFurtherImprovements: Boolean(planData.noFurtherImprovements),
            cannotDoReason: planData.cannotDoReason,
            summary: planData.summary,
            catalogueByKey: planData.catalogueByKey,
            diff: planData.diff,
          };
        }
      }

      if (data.needsMoreInfo && Array.isArray(data.questions)) {
        const promptText = [
          data.reason || "Tell me a bit more about that change.",
          ...data.questions.map((q: string) => `• ${q}`),
        ].join("\n");
        setChatLog((prev) => [
          ...prev,
          { id: `info-${Date.now()}`, role: "assistant", text: promptText },
        ]);
        return;
      }

      if (data.changed === false || data.noFurtherImprovements || !data.version) {
        if (!res.ok && !data.summary && !data.noFurtherImprovements && !data.cannotDoReason) {
          const friendly =
            data.error || "Could not update the design spec right now. Please try again.";
          setError(friendly);
          setErrorDetails(typeof data.details === "string" ? data.details : null);
          setChatLog((prev) => [
            ...prev,
            { id: `err-${Date.now()}`, role: "assistant", text: friendly },
          ]);
          return;
        }
        const honestMsg = data.noFurtherImprovements
          ? "No further improvements found"
          : data.summary || "No changes were applied to the design.";
        toast(honestMsg, { type: "info" });
        setChatLog((prev) => [
          ...prev,
          { id: `nc-${Date.now()}`, role: "assistant", text: honestMsg },
        ]);
        return;
      }

      const newVer = data.version;
      const summaryText =
        data.summary ||
        (data.diff?.summaryLines && data.diff.summaryLines[0]) ||
        `Saved v${newVer.version}.`;
      setVersions((prev) => [newVer, ...prev]);
      setActiveVersionNum(newVer.version);
      if (data.catalogueByKey) setCatalogueByKey(data.catalogueByKey);
      setProject((prev) => ({
        ...prev,
        title: newVer.spec.title,
        currentVersion: newVer.version,
        status: "draft",
      }));
      setRebuildNonce((n) => n + 1);
      toast(
        upgradeFromSpec
          ? `Enhanced (v${newVer.version}): ${summaryText}`
          : `Updated (v${newVer.version}): ${summaryText}`,
        { type: "success" }
      );
      setChatLog((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: upgradeFromSpec
            ? `Saved enhanced version v${newVer.version}. ${summaryText} Use Undo or Versions anytime to go back.`
            : `Saved v${newVer.version}. ${summaryText}`,
          diff: data.diff as SpecDiffSummary,
        },
      ]);
    } catch {
      const msg = "Could not apply that change right now. Please try again.";
      setError(msg);
      setChatLog((prev) => [...prev, { id: `err-${Date.now()}`, role: "assistant", text: msg }]);
    } finally {
      setRevising(false);
      if (upgradeFromSpec) setEnhancing(false);
    }
  };

  const runBuildLoop = async (versionNum: number) => {
    cancelBuildRef.current = false;
    setBuilding(true);
    setBuildFailure(null);
    setError(null);
    setIsPartialBuild(false);

    let buildId: string | undefined;
    let lastFailureReport: string | null = null;
    const maxAttempts = 3; // 2 repair rounds max

    try {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (cancelBuildRef.current) {
          setBuildStep("failed");
          setBuildFailure("Build cancelled.");
          return;
        }
        setBuildAttempt(attempt);
        setBuildStep(attempt === 1 ? "preparing" : "building");

        const res: Response = await fetch(`/api/studio/projects/${project.id}/build`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            version: versionNum,
            attempt,
            buildId,
            failureReport: lastFailureReport,
          }),
        });
        const data = (await safeReadJson<{
          buildId?: string;
          code?: string;
          staticValidationOk?: boolean;
          staticErrors?: string[];
          error?: string;
        }>(res)) ?? {};
        if (!res.ok) {
          throw new Error(data.error || "AI enhancement unavailable right now.");
        }
        buildId = data.buildId;
        setBuildStep("checking");

        if (data.staticValidationOk && data.code) {
          setBuiltCode(data.code);
          setBuildStep("finishing");
          setMainMode("3d");
          setMobileTab("3d");
          setBuildStep("done");
          setProject((prev) => ({ ...prev, status: "built" }));
          toast("3D concept model ready!", { type: "success" });
          return;
        }

        lastFailureReport = (data.staticErrors ?? []).join("; ");
      }

      // Still failed after 2 repair rounds -> seamlessly open direct deterministic 3D view
      setBuildStep(null);
      setBuildFailure(null);
      setRebuildNonce((n) => n + 1);
      switchViewMode("3d");
      setProject((prev) => ({ ...prev, status: "built" }));
      toast("Opened interactive 3D view directly from your spec.", { type: "info" });
    } catch {
      // Never show internal build/key errors to users — fall back silently to direct 3D view
      setBuildStep(null);
      setBuildFailure(null);
      setRebuildNonce((n) => n + 1);
      switchViewMode("3d");
      setProject((prev) => ({ ...prev, status: "built" }));
      toast("Opened interactive 3D view directly from your spec.", { type: "info" });
    } finally {
      setBuilding(false);
    }
  };

  const handleRestoreVersion = async (verNum: number) => {
    try {
      const res = await fetch(`/api/studio/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duplicateVersion: verNum }),
      });
      const data = await safeReadJson<{ version?: StudioVersionDoc; error?: string }>(res);
      if (!res.ok || !data?.version) throw new Error(data?.error || "Could not restore version");
      const restored = data.version;
      setVersions((prev) => [restored, ...prev]);
      setActiveVersionNum(restored.version);
      setProject((prev) => ({ ...prev, currentVersion: restored.version, status: "draft" }));
      toast(`Restored v${verNum} as v${restored.version}`, { type: "success" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restore failed");
    }
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (renameDraft.trim().length < 2) return;
    try {
      const res = await fetch(`/api/studio/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: renameDraft.trim() }),
      });
      if (!res.ok) throw new Error("Rename failed");
      setProject((prev) => ({ ...prev, title: renameDraft.trim() }));
      setRenaming(false);
      toast("Project renamed", { type: "success" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rename failed");
    }
  };

  const handleDelete = async () => {
    setConfirmDeleteOpen(false);
    const res = await fetch(`/api/studio/projects/${project.id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Project deleted", { type: "success" });
      router.push("/workspace/studio");
    } else {
      toast("Could not delete project", { type: "error" });
    }
  };

  const handleSaveThumbnail = async (dataUrl: string) => {
    setThumbnailUrl(dataUrl);
    await fetch(`/api/studio/projects/${project.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ thumbnailDataUrl: dataUrl }),
    }).catch(() => {});
  };

  const handleShareToCommunity = async () => {
    if (!activeVersionDoc || sharing) return;
    setSharing(true);
    try {
      const linkedSkus = aggregateSpecParts(activeVersionDoc.spec, catalogueByKey)
        .filter((r) => r.catalogue)
        .map((r) => `${r.qty}× ${r.catalogue!.name} (${r.catalogue!.sku})`);

      const caption = [
        `${activeVersionDoc.spec.title} — ${activeVersionDoc.spec.summary}`,
        linkedSkus.length > 0 ? `\nParts used:\n${linkedSkus.join("\n")}` : "",
        "\nConcept model. Sizes are approximate.",
      ]
        .filter(Boolean)
        .join("\n");

      const res = await fetch("/api/community/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "project",
          title: activeVersionDoc.spec.title,
          caption,
          media: thumbnailUrl ? [{ url: thumbnailUrl, type: "image" }] : [],
          visibility: "public",
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Could not create Community post");
      }
      toast("Shared to Community!", { type: "success" });
    } catch (err) {
      toast("Share unavailable", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setSharing(false);
    }
  };

  // Snapshot & autosave active design into shared History (debounced 2s; immediate on first open)
  const initialHistorySavedRef = useRef(false);
  useEffect(() => {
    if (!versions.length) return;
    const activeDoc = versions.find((v) => v.version === activeVersionNum) ?? versions[0];
    if (!activeDoc) return;
    const historyState: ConceptStudioHistoryState = {
      project,
      versions,
      activeVersionNum: activeDoc.version,
      mainMode,
      leftTab,
      mobileTab,
      archetypeId,
      archParams,
      selectedVariant: activeDoc.spec.variant ?? null,
      viewState: {
        hiddenPartIds: Array.from(hiddenPartIds),
        xRay: viewXRay,
        labelMode: viewLabelMode,
      },
    };
    const savePayload = {
      id: project.id,
      title: conceptStudioAdapter.makeTitle(historyState),
      summary: conceptStudioAdapter.makeSummary?.(historyState) ?? "",
      thumbnail: conceptStudioAdapter.makeThumbnail?.(historyState) ?? null,
      schemaVersion: conceptStudioAdapter.schemaVersion,
      payload: conceptStudioAdapter.serialize(historyState),
      extra: { mainMode, leftTab },
    };
    if (!initialHistorySavedRef.current) {
      initialHistorySavedRef.current = true;
      void studioHistory.saveNow(savePayload);
      return;
    }
    studioHistory.autosave(savePayload);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    project,
    versions,
    activeVersionNum,
    mainMode,
    leftTab,
    mobileTab,
    archetypeId,
    archParams,
    hiddenPartIds,
    viewXRay,
    viewLabelMode,
  ]);

  const handleSelectHistoryItem = async (item: HistoryItemMeta) => {
    if (item.id === project.id) return;
    const opened = await studioHistory.openItem(item.id);
    if (opened) {
      const migrated = conceptStudioAdapter.migrate(
        opened.payload.data,
        opened.payload.schemaVersion
      );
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
            viewState: migrated.viewState,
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
    router.push(`/workspace/studio/${encodeURIComponent(item.id)}`);
  };

  if (!activeVersionDoc) {
    return (
      <div className="mx-auto max-w-4xl p-8 text-center text-sm text-muted">
        No design spec versions found for this project.
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[1680px] min-w-0 flex-col gap-4 overflow-x-clip px-4 py-6 sm:px-6 lg:flex-row lg:items-start">
      <div className={mainMode === "3d" ? "hidden 2xl:block shrink-0" : "shrink-0"}>
        <HistoryPanel
          tool="concept-studio"
          items={studioHistory.items}
          activeId={project.id}
          loading={studioHistory.loading}
          errorRetrying={studioHistory.errorRetrying}
          offlineFallback={studioHistory.offlineFallback}
          saveStatus={studioHistory.saveStatus}
          isGuest={studioHistory.isGuest}
          activeCount={studioHistory.activeCount}
          maxItems={studioHistory.maxItems}
          limitMessage={studioHistory.limitMessage}
          onSelect={(item) => void handleSelectHistoryItem(item)}
          onNew={() => router.push("/workspace/studio")}
          onRename={async (item, nextTitle) => {
            const ok = await studioHistory.rename(item, nextTitle);
            if (item.id === project.id) {
              setProject((p) => ({ ...p, title: nextTitle }));
            }
            return ok;
          }}
          onTogglePin={studioHistory.togglePin}
          onDuplicate={studioHistory.duplicate}
          onDelete={studioHistory.softDelete}
          onRestore={studioHistory.restore}
          onHardDelete={studioHistory.hardDelete}
          onRetry={() => void studioHistory.refresh()}
          className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-120px)]"
        />
      </div>
      <div className="min-w-0 flex-1 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/workspace/studio"
            data-testid="studio-back-list"
            data-feature-id="studio.header.back"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface hover:bg-muted/10"
            aria-label="Back to Concept Studio"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            {renaming ? (
              <form onSubmit={handleRename} className="flex items-center gap-2">
                <input
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  className="rounded-lg border border-border bg-background px-2.5 py-1 text-sm"
                />
                <button type="submit" className="rounded-full bg-primary px-3 py-1 text-xs text-primary-fg">
                  Save
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <h1 className="font-heading text-xl font-bold">{project.title}</h1>
                <button
                  type="button"
                  aria-label="Rename project"
                  data-testid="studio-rename-btn"
                  data-feature-id="studio.header.rename"
                  onClick={() => {
                    setRenameDraft(project.title);
                    setRenaming(true);
                  }}
                  className="rounded-full p-1 text-muted hover:text-foreground"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <span className="rounded-full border border-border px-2 py-0.5 font-mono text-[11px] text-muted">
                  v{activeVersionDoc.version}
                </span>
                {isApproved && (
                  <span
                    data-testid="studio-approved-badge"
                    className="inline-flex items-center gap-1 rounded-full bg-green-500/15 px-2.5 py-0.5 text-[11px] font-medium text-green-400"
                  >
                    <CheckCircle2 className="h-3 w-3" /> Approved
                  </span>
                )}
                {sceneReport && (
                  <span
                    data-testid="studio-3d-readiness-badge"
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      sceneReport.status === "ready"
                        ? "bg-blue-500/15 text-blue-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    3D: {sceneReport.status === "ready" ? "Ready" : sceneReport.status === "empty" ? "Empty" : "Check warnings"}
                  </span>
                )}
              </div>
            )}
            <p className="text-xs text-muted line-clamp-1">{activeVersionDoc.spec.summary}</p>
            {activeVersionDoc.spec.provenance &&
              (activeVersionDoc.spec.provenance.rung === "archetype" ||
                activeVersionDoc.spec.provenance.rung === "generic") && (
                <p
                  data-testid="studio-honest-rung-note"
                  className="text-[11px] text-muted"
                >
                  Starter shapes — the custom design wasn&apos;t available this time.
                </p>
              )}
            {(process.env.NODE_ENV !== "production" || isAdmin) && activeVersionDoc.spec.provenance && (
              <div
                data-testid="studio-provenance-badge"
                className="mt-1 inline-flex flex-wrap items-center gap-1.5 rounded-full border border-border bg-background px-2 py-0.5 font-mono text-[10px] text-muted"
              >
                <span>rung:{activeVersionDoc.spec.provenance.rung}</span>
                <span>·</span>
                <span>{activeVersionDoc.spec.provenance.model}</span>
                <span>·</span>
                <span>attempts:{activeVersionDoc.spec.provenance.attempts}</span>
                {activeVersionDoc.spec.variant && (
                  <>
                    <span>·</span>
                    <span>{activeVersionDoc.spec.variant}</span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="studio-version-undo"
            data-feature-id="studio.header.undo"
            disabled={!canUndo}
            onClick={() => canUndo && setActiveVersionNum(sortedVersionsDesc[activeIdx + 1]!.version)}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5 text-xs hover:bg-muted/10 disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
          <button
            type="button"
            data-testid="studio-version-redo"
            data-feature-id="studio.header.redo"
            disabled={!canRedo}
            onClick={() => canRedo && setActiveVersionNum(sortedVersionsDesc[activeIdx - 1]!.version)}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5 text-xs hover:bg-muted/10 disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" /> Redo
          </button>
          <button
            type="button"
            data-testid="studio-version-history-toggle"
            data-feature-id="studio.header.versions"
            onClick={() => setShowHistory((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5 text-xs hover:bg-muted/10"
          >
            <History className="h-3.5 w-3.5" /> Versions ({versions.length})
          </button>
          {activeVersionDoc.spec.parts.length > 0 && (
            <button
              type="button"
              data-testid="studio-share-community"
              data-feature-id="studio.header.share"
              disabled={sharing}
              onClick={handleShareToCommunity}
              title="Share this concept summary and parts list to Community"
              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5 text-xs hover:bg-muted/10 disabled:opacity-40"
            >
              <Share2 className="h-3.5 w-3.5" /> Share
            </button>
          )}
          <button
            type="button"
            data-testid="studio-delete-btn"
            data-feature-id="studio.header.delete"
            onClick={() => setConfirmDeleteOpen(true)}
            title="Delete this Studio project"
            aria-label="Delete project"
            className="inline-flex items-center justify-center rounded-full border border-border bg-surface p-1.5 text-muted hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="studio-enhance-btn"
            data-feature-id="studio.header.enhance-ai"
            disabled={enhancing || revising}
            title="Add realistic family-appropriate details and save as a new version (Undo restores the previous one)"
            onClick={() => setEnhanceOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-fg hover:opacity-90 disabled:opacity-50"
          >
            <Sparkles className={`h-3.5 w-3.5 ${enhancing ? "animate-pulse" : ""}`} />
            {enhancing ? "Enhancing…" : "Enhance with AI"}
          </button>
        </div>
      </div>

      {enhanceOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enhance with AI"
          data-testid="studio-enhance-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendRevision(enhanceFocus, true);
              setEnhanceFocus("");
            }}
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 space-y-4 shadow-xl"
          >
            <div className="space-y-1">
              <h2 className="font-heading text-base font-bold">Enhance with AI</h2>
              <p className="text-xs text-muted">
                What should be improved? (optional) — only details suited for{" "}
                <strong className="text-foreground capitalize">
                  {(activeVersionDoc.spec.family ?? "this object").replace(/_/g, " ")}
                </strong>{" "}
                can be added.
              </p>
            </div>
            <input
              type="text"
              data-testid="studio-enhance-input"
              value={enhanceFocus}
              onChange={(e) => setEnhanceFocus(e.target.value)}
              placeholder="e.g. More armour detail, better tracks…"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none focus:border-primary"
            />
            <div className="flex flex-wrap gap-1.5">
              {getEnhanceSuggestionsForFamily(activeVersionDoc.spec.family ?? "freeform").map((chip, idx) => (
                <button
                  key={chip}
                  type="button"
                  data-testid={`studio-enhance-chip-${idx}`}
                  onClick={() => setEnhanceFocus(chip)}
                  className={`rounded-full border px-3 py-1 text-[11px] transition-colors ${
                    enhanceFocus === chip
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-background text-muted hover:text-foreground"
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                data-testid="studio-enhance-cancel"
                onClick={() => setEnhanceOpen(false)}
                className="rounded-full border border-border px-4 py-1.5 text-xs font-medium hover:bg-muted/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="studio-enhance-submit"
                disabled={enhancing || revising}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-fg hover:opacity-90 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" /> Enhance
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm project deletion"
          data-testid="studio-delete-confirm-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-5 space-y-4 shadow-xl">
            <h2 className="font-heading text-base font-bold">Delete this Studio project?</h2>
            <p className="text-xs text-muted">
              This will delete &ldquo;{project.title}&rdquo; and all {versions.length} saved version(s). This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                data-testid="studio-delete-cancel"
                onClick={() => setConfirmDeleteOpen(false)}
                className="rounded-full border border-border px-4 py-1.5 text-xs font-medium hover:bg-muted/10"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="studio-delete-confirm"
                onClick={() => void handleDelete()}
                className="rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                Delete project
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real Build Progress Bar */}
      {(building || buildStep === "failed") && (
        <div
          data-testid="studio-build-progress"
          className="rounded-2xl border border-border bg-surface p-4 text-xs space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              {buildStep === "failed" ? (
                <XCircle className="h-4 w-4 text-red-400" />
              ) : (
                <Sparkles className="h-4 w-4 animate-pulse" />
              )}
              <span>
                {buildStep === "preparing" && "Preparing parts…"}
                {buildStep === "building" && `Building the model (attempt ${buildAttempt}/3)…`}
                {buildStep === "checking" && "Checking it…"}
                {buildStep === "finishing" && "Finishing touches…"}
                {buildStep === "failed" && "Build stopped"}
              </span>
            </div>
            {building && (
              <button
                type="button"
                data-testid="studio-build-cancel"
                onClick={() => {
                  cancelBuildRef.current = true;
                }}
                className="rounded-full border border-border px-3 py-1 hover:bg-muted/10"
              >
                Cancel
              </button>
            )}
          </div>

          {buildFailure && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-2 text-amber-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <p>{buildFailure}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="studio-build-retry"
                  onClick={() => runBuildLoop(activeVersionDoc.version)}
                  className="rounded-full bg-primary px-3 py-1 text-primary-fg font-medium"
                >
                  Retry
                </button>
                <button
                  type="button"
                  data-testid="studio-build-fallback-3d"
                  onClick={() => {
                    setBuildFailure(null);
                    setBuildStep(null);
                    setRebuildNonce((n) => n + 1);
                    switchViewMode("3d");
                  }}
                  className="rounded-full border border-border px-3 py-1 text-foreground hover:bg-muted/10"
                >
                  Open direct 3D view
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="space-y-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-400">
          <p>{error}</p>
          {errorDetails && (
            <details className="text-[11px] text-muted">
              <summary className="cursor-pointer select-none hover:text-foreground">
                Details for support
              </summary>
              <pre className="mt-1 max-h-36 overflow-auto rounded-lg border border-border bg-background p-2 font-mono text-[10px] whitespace-pre-wrap">
                {errorDetails}
              </pre>
            </details>
          )}
        </div>
      )}

      {showHistory && (
        <div className="rounded-2xl border border-border bg-surface p-4" data-testid="studio-version-history">
          <div className="mb-2 text-xs font-semibold">Versions</div>
          <div className="flex flex-wrap gap-2">
            {sortedVersionsDesc.map((v) => (
              <div
                key={v.version}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                  v.version === activeVersionDoc.version ? "border-primary bg-primary/10" : "border-border"
                }`}
              >
                <button
                  type="button"
                  data-testid={`studio-version-select-${v.version}`}
                  onClick={() => setActiveVersionNum(v.version)}
                  className="text-left"
                >
                  <div className="font-mono font-semibold">
                    v{v.version}
                    {project.approvedVersion === v.version ? " ✓" : ""}
                  </div>
                  <div className="max-w-[180px] truncate text-[11px] text-muted">{v.changeNote}</div>
                </button>
                {v.version !== sortedVersionsDesc[0]?.version && (
                  <button
                    type="button"
                    data-testid={`studio-version-restore-${v.version}`}
                    onClick={() => handleRestoreVersion(v.version)}
                    title="Restore this version"
                    className="rounded-full border border-border p-1 hover:bg-muted/10"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Single canonical unified workbench tab strip */}
      <div className="flex flex-wrap items-center gap-1.5" data-testid="studio-view-tabs">
        <button
          type="button"
          data-testid="studio-mode-drawing"
          data-feature-id="studio.mode.drawing"
          onClick={() => switchViewMode("drawing")}
          className={`flex-1 rounded-full border px-4 py-1.5 text-xs font-medium lg:flex-none ${
            workbenchTab === "main" &&
            (mobileTab === "drawing" || (mobileTab !== "parts" && mobileTab !== "chat" && mainMode === "drawing"))
              ? "border-primary bg-primary/15 text-foreground"
              : "border-border text-muted hover:text-foreground"
          }`}
        >
          Drawing
        </button>
        <button
          type="button"
          data-testid="studio-mobile-tab-parts"
          onClick={() => setMobileTab("parts")}
          className={`flex-1 rounded-full border px-3 py-1.5 text-xs font-medium lg:hidden ${
            mobileTab === "parts"
              ? "border-primary bg-primary/15 text-foreground"
              : "border-border text-muted"
          }`}
        >
          Parts
        </button>
        <button
          type="button"
          data-testid="studio-mobile-tab-chat"
          onClick={() => setMobileTab("chat")}
          className={`flex-1 rounded-full border px-3 py-1.5 text-xs font-medium lg:hidden ${
            mobileTab === "chat"
              ? "border-primary bg-primary/15 text-foreground"
              : "border-border text-muted"
          }`}
        >
          Chat
        </button>
        <button
          type="button"
          data-testid="studio-mode-3d"
          data-feature-id="studio.mode.3d"
          onClick={() => switchViewMode("3d")}
          className={`flex-1 rounded-full border px-4 py-1.5 text-xs font-medium lg:flex-none ${
            workbenchTab === "main" &&
            (mobileTab === "3d" || (mobileTab !== "parts" && mobileTab !== "chat" && mainMode === "3d"))
              ? "border-primary bg-primary/15 text-foreground"
              : "border-border text-muted hover:text-foreground"
          }`}
        >
          3D
        </button>
        <span className="mx-0.5 hidden h-4 w-px bg-border lg:inline-block" />
        <button
          type="button"
          data-testid="studio-mode-wiring"
          onClick={() => {
            setWorkbenchTab("wiring");
            setMobileTab(mainMode === "3d" ? "3d" : "drawing");
          }}
          className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${
            workbenchTab === "wiring"
              ? "border-primary bg-primary/15 text-foreground"
              : "border-border text-muted hover:text-foreground"
          }`}
        >
          Wiring
        </button>
        <button
          type="button"
          data-testid="studio-mode-steps"
          onClick={() => {
            setWorkbenchTab("steps");
            setMobileTab(mainMode === "3d" ? "3d" : "drawing");
          }}
          className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${
            workbenchTab === "steps"
              ? "border-primary bg-primary/15 text-foreground"
              : "border-border text-muted hover:text-foreground"
          }`}
        >
          Build steps
        </button>
        <button
          type="button"
          data-testid="studio-mode-parts"
          onClick={() => {
            setWorkbenchTab("parts");
            setMobileTab(mainMode === "3d" ? "3d" : "drawing");
          }}
          className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${
            workbenchTab === "parts"
              ? "border-primary bg-primary/15 text-foreground"
              : "border-border text-muted hover:text-foreground"
          }`}
        >
          To buy
        </button>
      </div>

      {/* Main 3-column layout: Parts/Tree/Params | Drawing or 3D | Chat */}
      <div
        className={`grid gap-4 ${
          mainMode === "3d"
            ? "lg:grid-cols-[240px_minmax(0,1fr)_260px] xl:grid-cols-[280px_minmax(0,1fr)_280px]"
            : "lg:grid-cols-[320px_minmax(0,1fr)_320px]"
        }`}
      >
        <div className={`space-y-3 ${mobileTab === "parts" ? "block" : "hidden lg:block"}`}>
          <div className="flex gap-1 rounded-full border border-border bg-surface p-1 text-xs">
            {(
              [
                { id: "parts", label: "Parts" },
                { id: "tree", label: "Tree" },
                { id: "params", label: "Params" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`studio-left-tab-${t.id}`}
                onClick={() => setLeftTab(t.id)}
                className={`flex-1 rounded-full py-1 font-medium transition-colors ${
                  leftTab === t.id
                    ? "bg-primary text-primary-fg"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {leftTab === "parts" && (
            <StudioPartsTable
              spec={activeVersionDoc.spec}
              catalogueByKey={catalogueByKey}
              selectedPartId={selectedPartId}
              onSelectPart={setSelectedPartId}
              onAddToCart={handleAddToCart}
              onAddAllToCart={handleAddAllToCart}
              compact
            />
          )}
          {leftTab === "tree" && (
            <AssemblyTreePanel
              spec={activeVersionDoc.spec}
              selectedPartId={selectedPartId}
              hiddenPartIds={hiddenPartIds}
              isolatedPartId={isolatedPartId}
              onSelectPart={(id) => setSelectedPartId(id)}
              onToggleHide={handleToggleHidePart}
              onSetHiddenPartIds={handleSetHiddenPartIds}
              onToggleIsolate={handleToggleIsolatePart}
              onShowAll={handleShowAllHidden}
            />
          )}
          {leftTab === "params" && (
            <ArchetypeParamsPanel
              archetypeId={archetypeId}
              params={archParams}
              spec={activeVersionDoc.spec}
              onChangeParam={handleParamChange}
              onSelectArchetype={handleSelectArchetype}
            />
          )}
        </div>

        <div className={mobileTab === "drawing" || mobileTab === "3d" ? "block" : "hidden lg:block"}>
          {workbenchTab === "wiring" ? (
            <div className="space-y-3" data-testid="studio-workbench-wiring">
              <WiringPanel
                spec={activeVersionDoc.spec}
                netlist={buildCheckedNetlist(activeVersionDoc.spec)}
                selectedWireId={selectedWireId}
                onSelectWire={(w) => setSelectedWireId(w?.id ?? null)}
                defaultOpen
              />
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface px-4 py-2.5 text-xs">
                <span className="text-muted">Need live simulation or custom board layout?</span>
                <Link
                  href="/workspace/tools/circuit-sim"
                  className="rounded-full border border-border bg-background px-3 py-1 font-medium hover:border-primary/60"
                >
                  Open Circuit Simulator
                </Link>
                <Link
                  href="/workspace/tools/pcb-viewer"
                  className="rounded-full border border-border bg-background px-3 py-1 font-medium hover:border-primary/60"
                >
                  Open PCB Studio
                </Link>
              </div>
            </div>
          ) : workbenchTab === "steps" ? (
            <StudioBuildStepsPanel spec={activeVersionDoc.spec} />
          ) : workbenchTab === "parts" ? (
            <div className="space-y-3" data-testid="studio-workbench-parts">
              <StudioPartsTable
                spec={activeVersionDoc.spec}
                catalogueByKey={catalogueByKey}
                selectedPartId={selectedPartId}
                onSelectPart={setSelectedPartId}
                onAddToCart={handleAddToCart}
                onAddAllToCart={handleAddAllToCart}
              />
            </div>
          ) : mainMode === "3d" ? (
            <StudioViewerErrorBoundary
              resetKey={`${activeVersionDoc.version}-${rebuildNonce}`}
              onBackToDrawing={() => switchViewMode("drawing")}
              onRebuild={() => setRebuildNonce((n) => n + 1)}
              onOpenPartsList={() => {
                setLeftTab("parts");
                setMobileTab("parts");
              }}
            >
              <Studio3DViewer
                spec={activeVersionDoc.spec}
                code={builtCode}
                catalogueByKey={catalogueByKey}
                isPartial={isPartialBuild}
                selectedPartId={selectedPartId}
                hiddenPartIds={hiddenPartIds}
                isolatedPartId={isolatedPartId}
                initialLabelMode={viewLabelMode}
                initialDisplayMode={viewXRay ? "x-ray" : "shaded"}
                canUndoHide={hidePast.length > 0}
                canRedoHide={hideFuture.length > 0}
                onUndoHide={handleUndoHide}
                onRedoHide={handleRedoHide}
                onShowAllHidden={handleShowAllHidden}
                onSetHiddenPartIds={handleSetHiddenPartIds}
                onViewStateChange={(next) => {
                  setViewXRay(next.xRay);
                  setViewLabelMode(next.labelMode);
                }}
                onSelectPart={setSelectedPartId}
                onToggleHidePart={handleToggleHidePart}
                onAddToCart={handleAddToCart}
                onCaptureThumbnail={handleSaveThumbnail}
                onReportChange={setSceneReport}
                rebuildNonce={rebuildNonce}
              />
            </StudioViewerErrorBoundary>
          ) : (
            <StudioDrawingSheet
              spec={activeVersionDoc.spec}
              version={activeVersionDoc.version}
              selectedPartId={selectedPartId}
              onSelectPart={setSelectedPartId}
            />
          )}
        </div>

        <div
          className={`${mobileTab === "chat" ? "flex" : "hidden lg:flex"} flex-col rounded-2xl border border-border bg-surface h-[590px]`}
          data-testid="studio-chat-panel"
        >
          <div className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-semibold">
            <MessageSquare className="h-4 w-4" />
            Tell IU what to change
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 p-4 text-xs">
            {chatLog.map((entry) => (
              <div
                key={entry.id}
                className={`rounded-2xl px-3.5 py-2.5 ${
                  entry.role === "user"
                    ? "ml-6 bg-primary text-primary-fg"
                    : "mr-4 border border-border bg-background"
                }`}
              >
                <p>{entry.text}</p>
                {entry.diff && entry.diff.summaryLines.length > 0 && (
                  <div className="mt-2 border-t border-border/60 pt-2">
                    <div className="font-semibold mb-1">What changed:</div>
                    <ul className="list-disc pl-4 space-y-0.5 text-muted">
                      {entry.diff.summaryLines.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
            {revising && (
              <div className="mr-4 rounded-2xl border border-border bg-background px-3.5 py-2.5 text-muted animate-pulse">
                Updating design spec and redrawing…
              </div>
            )}
          </div>

          {activeVersionDoc.spec.assumptions.length > 0 && (
            <div
              data-testid="studio-project-assumptions"
              className="border-t border-border px-3 py-2 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  What I assumed
                </span>
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-muted max-h-20 overflow-y-auto">
                {activeVersionDoc.spec.assumptions.slice(0, 4).map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
          )}

          {activeVersionDoc.spec.openQuestions.length > 0 && (
            <div className="border-t border-border px-3 py-2 space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                Suggestions
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeVersionDoc.spec.openQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    data-testid="studio-chat-suggestion"
                    disabled={revising}
                    onClick={() => sendRevision(q)}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] hover:border-primary/60 text-left"
                  >
                    <Sparkles className="h-2.5 w-2.5 shrink-0" />
                    <span className="line-clamp-1">{q}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form
            className="flex items-center gap-2 border-t border-border p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (chatInput.trim().length >= 2) {
                sendRevision(chatInput.trim());
              }
            }}
          >
            <input
              type="text"
              data-testid="studio-chat-input"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="e.g. Make chassis longer, add a servo"
              className="flex-1 rounded-full border border-border bg-background px-3.5 py-2 text-xs outline-none focus:border-primary"
            />
            <button
              type="submit"
              data-testid="studio-chat-send"
              disabled={revising || chatInput.trim().length < 2}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-fg hover:opacity-90 disabled:opacity-40"
              aria-label="Send revision"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>
      </div>
    </div>
  );
}
