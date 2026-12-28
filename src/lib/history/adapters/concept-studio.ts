import type { HistoryAdapter } from "@/lib/history/types";
import type { DesignSpec } from "@/lib/studio/spec-schema";
import type { StudioProjectDoc, StudioVersionDoc } from "@/lib/studio/storage";
import { makeStudioIsoThumbnail } from "./thumbnails";

export interface ConceptStudioViewState {
  hiddenPartIds?: string[];
  xRay?: boolean;
  labelMode?: "all" | "selected" | "off";
}

export interface ConceptStudioHistoryState {
  project: StudioProjectDoc;
  versions: StudioVersionDoc[];
  activeVersionNum: number;
  mainMode: "drawing" | "3d";
  leftTab: "parts" | "tree" | "params";
  mobileTab: "drawing" | "parts" | "chat" | "3d";
  archetypeId?: string;
  archParams?: Record<string, number>;
  selectedVariant?: string | null;
  viewState?: ConceptStudioViewState;
}

export interface ConceptStudioHistoryPayload {
  project: StudioProjectDoc;
  versions: StudioVersionDoc[];
  activeVersionNum: number;
  mainMode: "drawing" | "3d";
  leftTab: "parts" | "tree" | "params";
  mobileTab: "drawing" | "parts" | "chat" | "3d";
  archetypeId?: string;
  archParams?: Record<string, number>;
  selectedVariant?: string | null;
  viewState?: ConceptStudioViewState;
}

export const conceptStudioAdapter: HistoryAdapter<
  ConceptStudioHistoryState,
  ConceptStudioHistoryPayload
> = {
  tool: "concept-studio",
  label: "3D Concept Studio",
  shortLabel: "Studio",
  icon: "box",
  route: "/workspace/studio",
  schemaVersion: 2,
  getItemRoute: (item) =>
    `/workspace/studio/${encodeURIComponent(item.id)}${item.extra?.mainMode === "3d" ? "?view=3d" : ""}`,
  makeTitle: (state) => state.project.title || "Untitled Concept",
  makeSummary: (state) => {
    const active =
      state.versions.find((v) => v.version === state.activeVersionNum) ?? state.versions[0];
    const partsCount = active?.spec.parts.length ?? 0;
    const shapesCount = active?.spec.shapes?.length ?? 0;
    const variant = state.selectedVariant ?? active?.spec.variant;
    return `${partsCount + shapesCount} parts/shapes · v${state.activeVersionNum}${variant ? ` · ${variant}` : ""}`;
  },
  makeThumbnail: (state) => {
    const active =
      state.versions.find((v) => v.version === state.activeVersionNum) ?? state.versions[0];
    if (!active?.spec) return null;
    return makeStudioIsoThumbnail(active.spec);
  },
  serialize: (state) => ({
    project: state.project,
    versions: state.versions.slice(0, 15),
    activeVersionNum: state.activeVersionNum,
    mainMode: state.mainMode,
    leftTab: state.leftTab,
    mobileTab: state.mobileTab,
    archetypeId: state.archetypeId,
    archParams: state.archParams,
    selectedVariant: state.selectedVariant,
    viewState: state.viewState,
  }),
  restore: (payload) => payload,
  migrate: (old, fromVersion) => {
    if (fromVersion >= 2 && old && typeof old === "object" && "versions" in old) {
      const p = old as Partial<ConceptStudioHistoryPayload>;
      if (p.project && Array.isArray(p.versions)) {
        return {
          project: p.project,
          versions: p.versions,
          activeVersionNum: p.activeVersionNum ?? p.versions[0]?.version ?? 1,
          mainMode: p.mainMode === "3d" ? "3d" : "drawing",
          leftTab: p.leftTab === "tree" || p.leftTab === "params" ? p.leftTab : "parts",
          mobileTab:
            p.mobileTab === "parts" || p.mobileTab === "chat" || p.mobileTab === "3d"
              ? p.mobileTab
              : "drawing",
          archetypeId: p.archetypeId,
          archParams: p.archParams,
          selectedVariant: p.selectedVariant ?? p.versions[0]?.spec.variant ?? null,
          viewState: p.viewState,
        };
      }
    }

    // Migrate v1 payload: either `{ spec }` or `{ project, version }`
    const raw = (old ?? {}) as {
      spec?: DesignSpec;
      project?: StudioProjectDoc;
      version?: StudioVersionDoc;
      title?: string;
    };
    const now = new Date().toISOString();
    const spec = raw.spec ?? raw.version?.spec;
    const version: StudioVersionDoc = raw.version ?? {
      version: 1,
      spec: spec!,
      changeNote: "Migrated from v1 history",
      createdBy: "planner",
      createdAt: now,
    };
    const project: StudioProjectDoc = raw.project ?? {
      id: "migrated",
      ownerUid: "local",
      title: raw.title ?? spec?.title ?? "Untitled Concept",
      status: "draft",
      currentVersion: version.version,
      approvedVersion: null,
      thumbnailUrl: null,
      createdAt: now,
      updatedAt: now,
    };
    return {
      project,
      versions: [version],
      activeVersionNum: version.version,
      mainMode: "drawing",
      leftTab: "parts",
      mobileTab: "drawing",
      selectedVariant: version.spec?.variant ?? null,
    };
  },
};
