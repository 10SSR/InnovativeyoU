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
  await batch.commit();

  return { project, version };
}

export async function listStudioProjects(ownerUid: string): Promise<StudioProjectDoc[]> {
  if (!isFirebaseAdminConfigured()) return [];
  const db = getAdminDb();
  const snap = await db
    .collection("studioProjects")
    .where("ownerUid", "==", ownerUid)
    .get();
  return (snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudioProjectDoc, "id">) }))).sort(
    (a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")
  );
}

export async function getStudioProjectWithVersions(
  projectId: string,
  ownerUid: string
): Promise<{
  project: StudioProjectDoc;
  versions: StudioVersionDoc[];
  builds: StudioBuildDoc[];
} | null> {
  if (!isFirebaseAdminConfigured()) return null;
  const db = getAdminDb();
  const ref = db.collection("studioProjects").doc(projectId);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const data = snap.data() as Omit<StudioProjectDoc, "id">;
  if (data.ownerUid !== ownerUid) return null;

  const [vSnap, bSnap] = await Promise.all([
    ref.collection("versions").orderBy("version", "desc").limit(50).get(),
    ref.collection("builds").orderBy("createdAt", "desc").limit(20).get(),
  ]);

  return {
    project: { id: snap.id, ...data },
    versions: vSnap.docs.map((d) => d.data() as StudioVersionDoc),
    builds: bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudioBuildDoc, "id">) })),
  };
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
  const db = getAdminDb();
  const ref = db.collection("studioProjects").doc(projectId);
  const now = new Date().toISOString();

  const snap = await ref.get();
  if (!snap.exists) return null;
  const data = snap.data() as Omit<StudioProjectDoc, "id">;
  if (data.ownerUid !== ownerUid) return null;

  const vSnap = await ref.collection("versions").doc(String(versionNumber)).get();
  if (!vSnap.exists) return null;

  const updates = {
    approvedVersion: versionNumber,
    status: "approved" as StudioProjectStatus,
    updatedAt: now,
  };
  await ref.update(updates);
  return { id: ref.id, ...data, ...updates };
}

export function normalizeUsageForLog(usage: TokenUsage) {
  return {
    promptTokens: usage.promptTokens,
    outputTokens: usage.outputTokens,
    totalTokens: usage.totalTokens,
  };
}
