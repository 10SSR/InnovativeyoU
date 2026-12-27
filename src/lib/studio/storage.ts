import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import type { DesignSpec, NormalizationLogEntry } from "./spec-schema";
import type { TokenUsage } from "./gemini-utils";

export type StudioProjectStatus = "draft" | "approved" | "building" | "built" | "partial" | "failed";

export interface StudioProjectDoc {
  id: string;
  ownerUid: string;
  title: string;
  status: StudioProjectStatus;
  currentVersion: number;
  approvedVersion: number | null;
  thumbnailUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudioVersionDoc {
  version: number;
  spec: DesignSpec;
  changeNote: string;
  createdBy: "user" | "planner";
  createdAt: string;
  normalizationLog?: NormalizationLogEntry[];
}

export interface StudioBuildAttemptRecord {
  attempt: number;
  code: string;
  staticValidationOk: boolean;
  staticErrors: string[];
  checkerReport: Record<string, unknown> | null;
  reviewerResult: { ok: boolean; issues: { partId?: string; severity: "high" | "low"; description: string }[] } | null;
  promptTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  latencyMs: number;
  outcome: "passed" | "failed_static" | "failed_checker" | "failed_reviewer" | "failed_error";
  errorSummary: string | null;
}

export interface StudioBuildDoc {
  id: string;
  projectId: string;
  version: number;
  status: "running" | "succeeded" | "partial" | "failed" | "cancelled";
  attempts: StudioBuildAttemptRecord[];
  finalCode: string | null;
  failureSummary: string | null;
  createdAt: string;
  updatedAt: string;
}

export type StudioUsageStage = "planner" | "planner-repair" | "planner-simplify" | "builder" | "reviewer";

export interface StudioUsageRow {
  uid: string | null;
  ipHash?: string | null;
  projectId: string | null;
  stage: StudioUsageStage;
  model: string;
  promptTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  latencyMs: number;
  outcome: "ok" | "error" | "rate_limited" | "validation_failed";
  errorCode?: string | null;
  day: string;
  createdAt: string;
}

export async function logStudioUsage(
  entry: Omit<StudioUsageRow, "day" | "createdAt">
): Promise<void> {
  if (!isFirebaseAdminConfigured()) return;
  try {
    const now = new Date();
    const row: StudioUsageRow = {
      ...entry,
      day: now.toISOString().slice(0, 10),
      createdAt: now.toISOString(),
    };
    const db = getAdminDb();
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      db.collection("studioUsage").add(row),
      new Promise<void>((resolve) => {
        timer = setTimeout(() => resolve(), 1500);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  } catch {
    // Non-fatal: logging must not break user workflow
  }
}

function sanitizeNormalizationLog(
  log?: NormalizationLogEntry[]
): NormalizationLogEntry[] {
  if (!log || log.length === 0) return [];
  return log.map((entry) => ({
    field: entry.field,
    from: entry.from === undefined ? null : entry.from,
    to: entry.to === undefined ? null : entry.to,
    reason: entry.reason,
  }));
}

const MAX_CACHED_PROJECTS = 50;
type CachedProjectEntry = {
  project: StudioProjectDoc;
  versions: StudioVersionDoc[];
  builds: StudioBuildDoc[];
};
const globalForStudioCache = globalThis as typeof globalThis & {
  __iyouStudioProjectsCache?: Map<string, CachedProjectEntry>;
};
const recentProjectsCache =
  globalForStudioCache.__iyouStudioProjectsCache ??
  (globalForStudioCache.__iyouStudioProjectsCache = new Map<string, CachedProjectEntry>());

function cacheStudioProject(
  project: StudioProjectDoc,
  versions: StudioVersionDoc[],
  builds: StudioBuildDoc[] = []
): void {
  if (recentProjectsCache.size >= MAX_CACHED_PROJECTS && !recentProjectsCache.has(project.id)) {
    const oldestKey = recentProjectsCache.keys().next().value;
    if (oldestKey) recentProjectsCache.delete(oldestKey);
  }
  recentProjectsCache.set(project.id, { project, versions, builds });
}

export async function createStudioProject(input: {
  ownerUid: string;
  spec: DesignSpec;
  changeNote?: string;
  createdBy?: "user" | "planner";
  normalizationLog?: NormalizationLogEntry[];
}): Promise<{ project: StudioProjectDoc; version: StudioVersionDoc }> {
  const db = getAdminDb();
  const now = new Date().toISOString();
  const ref = db.collection("studioProjects").doc();

  const project: StudioProjectDoc = {
    id: ref.id,
    ownerUid: input.ownerUid,
    title: input.spec.title,
    status: "draft",
    currentVersion: 1,
    approvedVersion: null,
    thumbnailUrl: null,
    createdAt: now,
    updatedAt: now,
  };

  const cleanLog = sanitizeNormalizationLog(input.normalizationLog);
  const version: StudioVersionDoc = {
    version: 1,
    spec: JSON.parse(JSON.stringify(input.spec)) as DesignSpec,
    changeNote: input.changeNote ?? "Initial concept spec",
    createdBy: input.createdBy ?? "planner",
    createdAt: now,
    ...(cleanLog.length > 0 ? { normalizationLog: cleanLog } : {}),
  };

  const batch = db.batch();
  batch.set(ref, project);
  batch.set(ref.collection("versions").doc("1"), version);
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    batch.commit(),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Firestore write timed out")), 3500);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });

  // Always cache locally so immediate navigation to /workspace/studio/[id] works even if
  // Firestore read quota is exhausted right after creating the project.
  cacheStudioProject(project, [version], []);

  return { project, version };
}

export async function listStudioProjects(ownerUid: string): Promise<StudioProjectDoc[]> {
  const cachedForUser = Array.from(recentProjectsCache.values())
    .filter((entry) => entry.project.ownerUid === ownerUid)
    .map((entry) => entry.project);

  if (!isFirebaseAdminConfigured()) return cachedForUser;
  try {
    const db = getAdminDb();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const snap = await Promise.race([
      db.collection("studioProjects").where("ownerUid", "==", ownerUid).get(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 2500);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
    if (!snap) return cachedForUser;
    return (snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudioProjectDoc, "id">) }))).sort(
      (a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")
    );
  } catch {
    return cachedForUser;
  }
}

export async function getStudioProjectWithVersions(
  projectId: string,
  ownerUid: string
): Promise<{
  project: StudioProjectDoc;
  versions: StudioVersionDoc[];
  builds: StudioBuildDoc[];
} | null> {
  const cached = recentProjectsCache.get(projectId);
  const cachedIfOwned = cached && cached.project.ownerUid === ownerUid ? cached : null;

  if (!isFirebaseAdminConfigured()) return cachedIfOwned;
  try {
    const db = getAdminDb();
    const ref = db.collection("studioProjects").doc(projectId);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const snap = await Promise.race([
      ref.get(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 2500);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
    if (!snap) return cachedIfOwned;
    if (!snap.exists) return cachedIfOwned;
    const data = snap.data() as Omit<StudioProjectDoc, "id">;
    if (data.ownerUid !== ownerUid) return null;

    let subTimer: ReturnType<typeof setTimeout> | undefined;
    const subResults = await Promise.race([
      Promise.all([
        ref.collection("versions").orderBy("version", "desc").limit(50).get(),
        ref.collection("builds").orderBy("createdAt", "desc").limit(20).get(),
      ]),
      new Promise<null>((resolve) => {
        subTimer = setTimeout(() => resolve(null), 2500);
      }),
    ]).finally(() => {
      if (subTimer) clearTimeout(subTimer);
    });

    if (!subResults) return cachedIfOwned;
    const [vSnap, bSnap] = subResults;
    const result = {
      project: { id: snap.id, ...data },
      versions: vSnap.docs.map((d) => d.data() as StudioVersionDoc),
      builds: bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudioBuildDoc, "id">) })),
    };
    cacheStudioProject(result.project, result.versions, result.builds);
    return result;
  } catch (err) {
    console.warn(
      "[studio-storage] getStudioProjectWithVersions failed, using cache if available:",
      err instanceof Error ? err.message : err
    );
    return cachedIfOwned;
  }
}

export async function appendStudioVersion(input: {
  projectId: string;
  ownerUid: string;
  spec: DesignSpec;
  changeNote: string;
  createdBy: "user" | "planner";
  normalizationLog?: NormalizationLogEntry[];
}): Promise<StudioVersionDoc | null> {
  const db = getAdminDb();
  const ref = db.collection("studioProjects").doc(input.projectId);
  const now = new Date().toISOString();

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const data = snap.data() as Omit<StudioProjectDoc, "id">;
    if (data.ownerUid !== input.ownerUid) return null;

    const nextVersion = (data.currentVersion ?? 0) + 1;
    const cleanLog = sanitizeNormalizationLog(input.normalizationLog);
    const versionDoc: StudioVersionDoc = {
      version: nextVersion,
      spec: JSON.parse(JSON.stringify(input.spec)) as DesignSpec,
      changeNote: input.changeNote,
      createdBy: input.createdBy,
      createdAt: now,
      ...(cleanLog.length > 0 ? { normalizationLog: cleanLog } : {}),
    };

    tx.set(ref.collection("versions").doc(String(nextVersion)), versionDoc);
    tx.update(ref, {
      title: input.spec.title,
      currentVersion: nextVersion,
      status: "draft",
      updatedAt: now,
    });

    return versionDoc;
  });
}

export async function approveStudioVersion(
  projectId: string,
  ownerUid: string,
  versionNumber: number
): Promise<StudioProjectDoc | null> {
  const now = new Date().toISOString();
  const cached = recentProjectsCache.get(projectId);
  const cachedIfOwned = cached && cached.project.ownerUid === ownerUid ? cached : null;

  const approveInCache = (): StudioProjectDoc | null => {
    if (!cachedIfOwned) return null;
    const updated: StudioProjectDoc = {
      ...cachedIfOwned.project,
      approvedVersion: versionNumber,
      status: "approved",
      updatedAt: now,
    };
    cacheStudioProject(updated, cachedIfOwned.versions, cachedIfOwned.builds);
    return updated;
  };

  if (!isFirebaseAdminConfigured()) return approveInCache();

  try {
    const db = getAdminDb();
    const ref = db.collection("studioProjects").doc(projectId);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const snap = await Promise.race([
      ref.get(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 2500);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
    if (!snap) return approveInCache();
    if (!snap.exists) return approveInCache();
    const data = snap.data() as Omit<StudioProjectDoc, "id">;
    if (data.ownerUid !== ownerUid) return null;

    let vTimer: ReturnType<typeof setTimeout> | undefined;
    const vSnap = await Promise.race([
      ref.collection("versions").doc(String(versionNumber)).get(),
      new Promise<null>((resolve) => {
        vTimer = setTimeout(() => resolve(null), 2500);
      }),
    ]).finally(() => {
      if (vTimer) clearTimeout(vTimer);
    });
    if (!vSnap) return approveInCache();
    if (!vSnap.exists) return approveInCache();

    const updates = {
      approvedVersion: versionNumber,
      status: "approved" as StudioProjectStatus,
      updatedAt: now,
    };
    let uTimer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      ref.update(updates),
      new Promise<void>((resolve) => {
        uTimer = setTimeout(() => resolve(), 2500);
      }),
    ]).finally(() => {
      if (uTimer) clearTimeout(uTimer);
    });
    const updated: StudioProjectDoc = { id: ref.id, ...data, ...updates };
    if (cachedIfOwned) {
      cacheStudioProject(updated, cachedIfOwned.versions, cachedIfOwned.builds);
    }
    return updated;
  } catch (err) {
    console.warn(
      "[studio-storage] approveStudioVersion failed, falling back to cache:",
      err instanceof Error ? err.message : err
    );
    return approveInCache();
  }
}

export function normalizeUsageForLog(usage: TokenUsage) {
  return {
    promptTokens: usage.promptTokens,
    outputTokens: usage.outputTokens,
    totalTokens: usage.totalTokens,
  };
}
