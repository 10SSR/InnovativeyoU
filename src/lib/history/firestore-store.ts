import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";
import type {
  HistoryItemMeta,
  HistoryPayloadEnvelope,
  HistoryToolId,
} from "./types";

const FIRESTORE_TIMEOUT_MS = 2800;

async function withTimeout<T>(promise: Promise<T>, ms = FIRESTORE_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function historyCol(uid: string) {
  return collection(getFirebaseDb(), "users", uid, "history");
}

function historyDoc(uid: string, itemId: string) {
  return doc(getFirebaseDb(), "users", uid, "history", itemId);
}

function payloadDoc(uid: string, itemId: string) {
  return doc(getFirebaseDb(), "users", uid, "history", itemId, "payload", "main");
}

function normalizeRemoteItem(id: string, data: Record<string, unknown>, uid: string): HistoryItemMeta {
  return {
    id,
    tool: String(data.tool ?? "concept-studio") as HistoryToolId,
    title: String(data.title ?? "Untitled"),
    summary: String(data.summary ?? ""),
    thumbnail: typeof data.thumbnail === "string" ? data.thumbnail : null,
    createdAt: String(data.createdAt ?? new Date().toISOString()),
    updatedAt: String(data.updatedAt ?? new Date().toISOString()),
    lastOpenedAt: String(data.lastOpenedAt ?? data.updatedAt ?? new Date().toISOString()),
    pinned: Boolean(data.pinned),
    deletedAt: typeof data.deletedAt === "string" ? data.deletedAt : null,
    schemaVersion: Number(data.schemaVersion ?? 1),
    payloadRef: String(data.payloadRef ?? `users/${uid}/history/${id}/payload/main`),
    payloadSizeBytes:
      typeof data.payloadSizeBytes === "number" ? data.payloadSizeBytes : undefined,
    source:
      data.source === "ai_conversations" || data.source === "guides"
        ? data.source
        : "history",
    extra:
      data.extra && typeof data.extra === "object"
        ? (data.extra as Record<string, string | number | boolean | null>)
        : undefined,
  };
}

export async function fsListHistoryMeta(uid: string): Promise<HistoryItemMeta[]> {
  const q = query(historyCol(uid), orderBy("updatedAt", "desc"));
  const snap = await withTimeout(getDocs(q));
  return snap.docs.map((d) =>
    normalizeRemoteItem(d.id, d.data() as Record<string, unknown>, uid)
  );
}

export async function fsGetHistoryMeta(
  uid: string,
  itemId: string
): Promise<HistoryItemMeta | null> {
  const snap = await withTimeout(getDoc(historyDoc(uid, itemId)));
  if (!snap.exists()) return null;
  return normalizeRemoteItem(snap.id, snap.data() as Record<string, unknown>, uid);
}

export async function fsGetHistoryPayload(
  uid: string,
  itemId: string
): Promise<HistoryPayloadEnvelope | null> {
  const snap = await withTimeout(getDoc(payloadDoc(uid, itemId)));
  if (!snap.exists()) return null;
  const data = snap.data() as Record<string, unknown>;
  return {
    schemaVersion: Number(data.schemaVersion ?? 1),
    updatedAt: String(data.updatedAt ?? new Date().toISOString()),
    data: data.data ?? null,
  };
}

export async function fsUpsertHistoryItem(
  uid: string,
  item: HistoryItemMeta,
  payload?: HistoryPayloadEnvelope
): Promise<void> {
  const db = getFirebaseDb();
  const batch = writeBatch(db);
  const { pendingSync: _ps, pendingDelete: _pd, ...clean } = item;
  void _ps;
  void _pd;
  const docBody: Record<string, unknown> = {
    ...clean,
    payloadRef: `users/${uid}/history/${item.id}/payload/main`,
  };
  // Strip undefined fields (Firestore rejects undefined values)
  for (const key of Object.keys(docBody)) {
    if (docBody[key] === undefined) delete docBody[key];
  }
  batch.set(historyDoc(uid, item.id), docBody, { merge: true });
  if (payload) {
    const cleanPayloadData = JSON.parse(JSON.stringify(payload.data ?? null));
    batch.set(payloadDoc(uid, item.id), {
      schemaVersion: payload.schemaVersion,
      updatedAt: payload.updatedAt,
      data: cleanPayloadData,
    });
  }
  await withTimeout(batch.commit());
}

export async function fsPatchHistoryMeta(
  uid: string,
  itemId: string,
  patch: Partial<
    Pick<HistoryItemMeta, "title" | "summary" | "pinned" | "deletedAt" | "lastOpenedAt" | "updatedAt">
  >
): Promise<void> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined) clean[k] = v;
  }
  await withTimeout(updateDoc(historyDoc(uid, itemId), clean));
}

export async function fsHardDeleteHistoryItem(uid: string, itemId: string): Promise<void> {
  await withTimeout(deleteDoc(payloadDoc(uid, itemId))).catch(() => {});
  await withTimeout(deleteDoc(historyDoc(uid, itemId)));
}
