import "server-only";
import { FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getAiLimitsConfig } from "@/lib/ai/limits.config";
import type { Product } from "@/types/domain";

export type OwnerType = "guest" | "user";

export interface ConversationOwner {
  ownerType: OwnerType;
  ownerId: string;
}

export interface ConversationSummary {
  id: string;
  ownerType: OwnerType;
  ownerId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  projectId?: string | null;
}

export interface ConversationMessage {
  id: string;
  role: "user" | "model";
  content: string;
  productCards?: Product[];
  createdAt: string;
}

const ERROR_MESSAGE_PATTERNS = [
  /^AI request failed$/i,
  /^\*\*Error:\*\*/i,
  /^The AI assistant encountered an error/i,
  /^We're getting a lot of requests right now/i,
];

export function isErrorHistoryMessage(content: string): boolean {
  const trimmed = content.trim();
  if (!trimmed) return true;
  return ERROR_MESSAGE_PATTERNS.some((re) => re.test(trimmed));
}

function toMillis(value: unknown): number | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof (value as { toMillis?: () => number }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === "string") {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === "number") return value;
  return null;
}

function toIsoString(value: unknown): string {
  const ms = toMillis(value);
  return ms !== null ? new Date(ms).toISOString() : new Date().toISOString();
}

export function isExpiredTimestamp(expiresAt: unknown, nowMs = Date.now()): boolean {
  if (!expiresAt) return false;
  const ms = toMillis(expiresAt);
  if (ms === null) return false;
  return ms < nowMs;
}

export function generateConversationTitle(firstMessage: string): string {
  const singleLine = firstMessage.replace(/\s+/g, " ").trim();
  if (!singleLine) return "New hardware chat";
  if (singleLine.length <= 60) return singleLine;
  return `${singleLine.slice(0, 57).trimEnd()}...`;
}

/**
 * Trims conversation history to fit within a token budget while ensuring:
 * 1. Error messages are excluded.
 * 2. Turns alternate cleanly and start with "user".
 * 3. When combined with the new user message, the full history ends with "user".
 */
export function buildGeminiContents(
  history: Array<{ role: "user" | "assistant" | "model"; content: string }>,
  currentUserMessage: string,
  tokenBudget = getAiLimitsConfig().HISTORY_TOKEN_BUDGET
): Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> {
  const normalized: Array<{ role: "user" | "model"; text: string }> = [];

  for (const turn of history) {
    if (isErrorHistoryMessage(turn.content)) continue;
    const role: "user" | "model" = turn.role === "user" ? "user" : "model";
    const last = normalized[normalized.length - 1];
    if (last && last.role === role) {
      // Merge consecutive same-role turns to keep strict alternation
      last.text = `${last.text}\n\n${turn.content.trim()}`;
    } else {
      normalized.push({ role, text: turn.content.trim() });
    }
  }

  // Reserve budget for the current user message
  const currentTokens = Math.ceil(currentUserMessage.length / 4);
  let remainingChars = Math.max(0, (tokenBudget - currentTokens) * 4);

  const keptReversed: Array<{ role: "user" | "model"; text: string }> = [];
  for (let i = normalized.length - 1; i >= 0; i--) {
    const item = normalized[i]!;
    if (item.text.length > remainingChars && keptReversed.length > 0) {
      break;
    }
    const clipped =
      item.text.length > remainingChars && remainingChars > 100
        ? item.text.slice(-remainingChars)
        : item.text;
    keptReversed.push({ role: item.role, text: clipped });
    remainingChars -= clipped.length;
    if (remainingChars <= 0) break;
  }

  const kept = keptReversed.reverse();
  // Gemini expects conversation history to start with a user turn
  while (kept.length > 0 && kept[0]!.role !== "user") {
    kept.shift();
  }
  // And before appending the current user turn, history must end with a model turn
  while (kept.length > 0 && kept[kept.length - 1]!.role === "user") {
    kept.pop();
  }

  return [
    ...kept.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    { role: "user", parts: [{ text: currentUserMessage }] },
  ];
}

function getDb(dbOverride?: Firestore): Firestore | null {
  if (dbOverride) return dbOverride;
  return isFirebaseAdminConfigured() ? getAdminDb() : null;
}

export async function listConversations(
  owner: ConversationOwner,
  options?: { query?: string; limit?: number; dbOverride?: Firestore; nowMs?: number }
): Promise<ConversationSummary[]> {
  const db = getDb(options?.dbOverride);
  if (!db) return [];

  const nowMs = options?.nowMs ?? Date.now();
  const limit = options?.limit ?? 50;

  let docs: FirebaseFirestore.QueryDocumentSnapshot[];
  try {
    const snap = await db
      .collection("ai_conversations")
      .where("ownerType", "==", owner.ownerType)
      .where("ownerId", "==", owner.ownerId)
      .orderBy("updatedAt", "desc")
      .limit(limit)
      .get();
    docs = snap.docs;
  } catch {
    // Fallback when composite index is not yet deployed: query by single-field ownerId
    const fallbackSnap = await db
      .collection("ai_conversations")
      .where("ownerId", "==", owner.ownerId)
      .get();
    docs = fallbackSnap.docs
      .filter((d) => d.data().ownerType === owner.ownerType)
      .sort((a, b) => (toMillis(b.data().updatedAt) ?? 0) - (toMillis(a.data().updatedAt) ?? 0))
      .slice(0, limit);
  }

  const q = options?.query?.trim().toLowerCase();
  const results: ConversationSummary[] = [];

  for (const doc of docs) {
    const data = doc.data();
    if (isExpiredTimestamp(data.expiresAt, nowMs)) {
      continue;
    }
    const title = String(data.title ?? "Untitled chat");
    if (q && !title.toLowerCase().includes(q)) {
      continue;
    }
    results.push({
      id: doc.id,
      ownerType: data.ownerType as OwnerType,
      ownerId: String(data.ownerId),
      title,
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
      messageCount: Number(data.messageCount ?? 0),
      projectId: (data.projectId as string | null | undefined) ?? null,
    });
  }

  return results;
}

export async function getConversationWithMessages(
  owner: ConversationOwner,
  conversationId: string,
  options?: { dbOverride?: Firestore; nowMs?: number }
): Promise<{ conversation: ConversationSummary; messages: ConversationMessage[] } | null> {
  const db = getDb(options?.dbOverride);
  if (!db) return null;

  const nowMs = options?.nowMs ?? Date.now();
  const convRef = db.collection("ai_conversations").doc(conversationId);
  const convSnap = await convRef.get();
  if (!convSnap.exists) return null;

  const data = convSnap.data()!;
  if (data.ownerType !== owner.ownerType || data.ownerId !== owner.ownerId) {
    return null;
  }
  if (isExpiredTimestamp(data.expiresAt, nowMs)) {
    return null;
  }

  const msgSnap = await convRef.collection("messages").orderBy("createdAt", "asc").get();
  const messages: ConversationMessage[] = [];
  for (const doc of msgSnap.docs) {
    const m = doc.data();
    const content = String(m.content ?? "");
    if (isErrorHistoryMessage(content)) continue;
    messages.push({
      id: doc.id,
      role: m.role === "user" ? "user" : "model",
      content,
      productCards: Array.isArray(m.productCards) ? (m.productCards as Product[]) : undefined,
      createdAt: toIsoString(m.createdAt),
    });
  }

  return {
    conversation: {
      id: convSnap.id,
      ownerType: data.ownerType as OwnerType,
      ownerId: String(data.ownerId),
      title: String(data.title ?? "Untitled chat"),
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
      messageCount: Number(data.messageCount ?? messages.length),
      projectId: (data.projectId as string | null | undefined) ?? null,
    },
    messages,
  };
}

export async function appendConversationTurn(
  owner: ConversationOwner,
  params: {
    conversationId?: string | null;
    projectId?: string | null;
    userMessage: string;
    modelMessage: string;
    productCards?: Product[];
    dbOverride?: Firestore;
    nowMs?: number;
  }
): Promise<string | null> {
  if (isErrorHistoryMessage(params.modelMessage)) {
    return params.conversationId ?? null;
  }

  const db = getDb(params.dbOverride);
  if (!db) return null;

  const cfg = getAiLimitsConfig();
  const nowMs = params.nowMs ?? Date.now();
  const nowTs = Timestamp.fromMillis(nowMs);
  const modelTs = Timestamp.fromMillis(nowMs + 1);
  const expiresAtTs =
    owner.ownerType === "guest"
      ? Timestamp.fromMillis(nowMs + cfg.GUEST_RETENTION_DAYS * 24 * 60 * 60 * 1000)
      : null;

  let convId = params.conversationId ?? null;
  let convRef = convId ? db.collection("ai_conversations").doc(convId) : null;

  if (convRef) {
    const existing = await convRef.get();
    if (!existing.exists) {
      convRef = null;
      convId = null;
    } else {
      const data = existing.data()!;
      if (data.ownerType !== owner.ownerType || data.ownerId !== owner.ownerId) {
        throw new Error("Forbidden conversation access");
      }
      if (isExpiredTimestamp(data.expiresAt, nowMs)) {
        convRef = null;
        convId = null;
      }
    }
  }

  if (!convRef) {
    convRef = db.collection("ai_conversations").doc();
    convId = convRef.id;
    const newDoc: Record<string, unknown> = {
      ownerType: owner.ownerType,
      ownerId: owner.ownerId,
      title: generateConversationTitle(params.userMessage),
      createdAt: nowTs,
      updatedAt: nowTs,
      messageCount: 2,
      projectId: params.projectId ?? null,
    };
    if (expiresAtTs) {
      newDoc.expiresAt = expiresAtTs;
    }
    await convRef.set(newDoc);
  } else {
    const updateDoc: Record<string, unknown> = {
      updatedAt: nowTs,
      messageCount: FieldValue.increment(2),
    };
    if (expiresAtTs) {
      updateDoc.expiresAt = expiresAtTs;
    }
    await convRef.update(updateDoc);
  }

  const msgCol = convRef.collection("messages");
  const batch = db.batch();
  batch.set(msgCol.doc(), {
    role: "user",
    content: params.userMessage,
    createdAt: nowTs,
  });
  batch.set(msgCol.doc(), {
    role: "model",
    content: params.modelMessage,
    productCards: params.productCards && params.productCards.length > 0 ? params.productCards : null,
    createdAt: modelTs,
  });
  await batch.commit();

  return convId;
}

export async function renameConversation(
  owner: ConversationOwner,
  conversationId: string,
  title: string,
  options?: { dbOverride?: Firestore; nowMs?: number }
): Promise<boolean> {
  const db = getDb(options?.dbOverride);
  if (!db) return false;

  const nowMs = options?.nowMs ?? Date.now();
  const convRef = db.collection("ai_conversations").doc(conversationId);
  const snap = await convRef.get();
  if (!snap.exists) return false;

  const data = snap.data()!;
  if (data.ownerType !== owner.ownerType || data.ownerId !== owner.ownerId) {
    return false;
  }
  if (isExpiredTimestamp(data.expiresAt, nowMs)) {
    return false;
  }

  await convRef.update({
    title: title.trim().slice(0, 100),
  });
  return true;
}

async function deleteConversationDocAndMessages(
  db: Firestore,
  convRef: FirebaseFirestore.DocumentReference
): Promise<void> {
  const msgSnap = await convRef.collection("messages").get();
  const docs = msgSnap.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = db.batch();
    docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  await convRef.delete();
}

export async function deleteConversation(
  owner: ConversationOwner,
  conversationId: string,
  options?: { dbOverride?: Firestore }
): Promise<boolean> {
  const db = getDb(options?.dbOverride);
  if (!db) return false;

  const convRef = db.collection("ai_conversations").doc(conversationId);
  const snap = await convRef.get();
  if (!snap.exists) return false;

  const data = snap.data()!;
  if (data.ownerType !== owner.ownerType || data.ownerId !== owner.ownerId) {
    return false;
  }

  await deleteConversationDocAndMessages(db, convRef);
  return true;
}

export async function deleteAllUserConversations(
  uid: string,
  options?: { dbOverride?: Firestore }
): Promise<number> {
  const db = getDb(options?.dbOverride);
  if (!db) return 0;

  const snap = await db
    .collection("ai_conversations")
    .where("ownerType", "==", "user")
    .where("ownerId", "==", uid)
    .get();

  let count = 0;
  for (const doc of snap.docs) {
    await deleteConversationDocAndMessages(db, doc.ref);
    count++;
  }
  return count;
}

export async function migrateGuestConversationsToUser(
  guestId: string,
  uid: string,
  options?: { dbOverride?: Firestore; nowMs?: number }
): Promise<{ migratedCount: number; alreadyMigrated: boolean; conflict: boolean }> {
  const db = getDb(options?.dbOverride);
  if (!db || !guestId || !uid) {
    return { migratedCount: 0, alreadyMigrated: false, conflict: false };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const claimRef = db.collection("ai_guest_migrations").doc(guestId);

  const claimStatus = await db.runTransaction(async (tx) => {
    const claimSnap = await tx.get(claimRef);
    if (claimSnap.exists) {
      const claimedBy = claimSnap.data()?.claimedBy;
      if (claimedBy === uid) {
        return "already_migrated" as const;
      }
      return "conflict" as const;
    }
    tx.set(claimRef, {
      claimedBy: uid,
      migratedAt: Timestamp.fromMillis(nowMs),
    });
    return "claimed" as const;
  });

  if (claimStatus === "already_migrated") {
    return { migratedCount: 0, alreadyMigrated: true, conflict: false };
  }
  if (claimStatus === "conflict") {
    return { migratedCount: 0, alreadyMigrated: false, conflict: true };
  }

  const convSnap = await db
    .collection("ai_conversations")
    .where("ownerType", "==", "guest")
    .where("ownerId", "==", guestId)
    .get();

  let migratedCount = 0;
  const batch = db.batch();
  for (const doc of convSnap.docs) {
    const data = doc.data();
    if (isExpiredTimestamp(data.expiresAt, nowMs)) {
      continue;
    }
    batch.update(doc.ref, {
      ownerType: "user",
      ownerId: uid,
      expiresAt: FieldValue.delete(),
    });
    migratedCount++;
  }
  if (migratedCount > 0) {
    await batch.commit();
  }

  return { migratedCount, alreadyMigrated: false, conflict: false };
}
