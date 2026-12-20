import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getGuideLimitsConfig() {
  return {
    DAILY_LIMIT: parsePositiveInt(process.env.GUIDE_DAILY_LIMIT, 5),
    MAX_STEPS: parsePositiveInt(process.env.GUIDE_MAX_STEPS, 12),
    MAX_PROMPT_CHARS: parsePositiveInt(process.env.GUIDE_MAX_PROMPT_CHARS, 2000),
  };
}

export async function checkAndIncrementGuideQuota(userId: string): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}> {
  const { DAILY_LIMIT } = getGuideLimitsConfig();
  if (!isFirebaseAdminConfigured()) {
    return { allowed: true, used: 0, limit: DAILY_LIMIT, remaining: DAILY_LIMIT };
  }

  const db = getAdminDb();
  const day = new Date().toISOString().slice(0, 10);
  const docRef = db.collection("guide_usage").doc(`${userId}_${day}`);

  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(docRef);
    const current = snap.exists ? Number(snap.data()?.count ?? 0) : 0;
    if (current >= DAILY_LIMIT) {
      return { allowed: false, used: current, limit: DAILY_LIMIT, remaining: 0 };
    }
    const next = current + 1;
    tx.set(
      docRef,
      {
        userId,
        day,
        count: next,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return {
      allowed: true,
      used: next,
      limit: DAILY_LIMIT,
      remaining: Math.max(0, DAILY_LIMIT - next),
    };
  });

  return result;
}

export async function refundGuideQuota(userId: string): Promise<void> {
  if (!isFirebaseAdminConfigured()) return;
  try {
    const db = getAdminDb();
    const day = new Date().toISOString().slice(0, 10);
    const docRef = db.collection("guide_usage").doc(`${userId}_${day}`);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      const current = snap.exists ? Number(snap.data()?.count ?? 0) : 0;
      if (current > 0) {
        tx.update(docRef, { count: current - 1, updatedAt: new Date().toISOString() });
      }
    });
  } catch {
    // non-blocking
  }
}
