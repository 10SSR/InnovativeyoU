import "server-only";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getAiLimitsConfig } from "@/lib/ai/limits.config";
import { hashClientIp } from "@/lib/ai/guest-identity";

export type QuotaFailureReason =
  | "guest_quota_exhausted"
  | "safety_throttled"
  | "guest_check_failed";

export interface AiAccessDecision {
  allowed: boolean;
  reason?: QuotaFailureReason;
  degraded: boolean;
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

async function isGlobalBudgetExceeded(db: Firestore, budget: number): Promise<boolean> {
  try {
    const today = getTodayKey();
    const snap = await db.collection("ai_usage").doc(`global_${today}`).get();
    if (!snap.exists) return false;
    const estimated = Number(snap.data()?.estimated_tokens ?? 0);
    return estimated >= budget;
  } catch (err) {
    console.error("Global AI budget check failed:", err instanceof Error ? err.message : "unknown");
    return false;
  }
}

export async function checkAiAccessAndIncrement({
  userId,
  guestId,
  ip,
  dbOverride,
}: {
  userId: string | null;
  guestId: string | null;
  ip: string;
  dbOverride?: Firestore;
}): Promise<AiAccessDecision> {
  const cfg = getAiLimitsConfig();
  const db = dbOverride ?? (isFirebaseAdminConfigured() ? getAdminDb() : null);

  // Per-minute burst limiter (applies to both signed-in users and guests)
  const burstActor = userId ? `user:${userId}` : `guest:${guestId ?? hashClientIp(ip)}`;
  if (dbOverride == null) {
    const burstOk = await checkRateLimit(
      `ai_burst:${burstActor}`,
      cfg.BURST_LIMIT_PER_MINUTE,
      cfg.BURST_WINDOW_SECONDS
    );
    if (!burstOk) {
      return { allowed: false, reason: "safety_throttled", degraded: false };
    }
  }

  if (!db) {
    return { allowed: true, degraded: false };
  }

  const degraded = await isGlobalBudgetExceeded(db, cfg.GLOBAL_DAILY_TOKEN_BUDGET);

  // Signed-up users: no guest quota, only hidden daily safety cap (log & continue on tracking failure)
  if (userId) {
    const today = getTodayKey();
    const docRef = db.collection("ai_usage").doc(`user_${userId}_${today}`);
    try {
      const allowed = await db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        const current = snap.exists ? Number(snap.data()?.request_count ?? 0) : 0;
        if (current >= cfg.USER_DAILY_SAFETY_CAP) {
          return false;
        }
        tx.set(
          docRef,
          {
            actor_key: `user_${userId}`,
            owner_type: "user",
            day: today,
            request_count: current + 1,
            updated_at: new Date().toISOString(),
          },
          { merge: true }
        );
        return true;
      });
      if (!allowed) {
        return { allowed: false, reason: "safety_throttled", degraded };
      }
    } catch (err) {
      console.error("User AI usage tracking failed:", err instanceof Error ? err.message : "unknown");
    }
    return { allowed: true, degraded };
  }

  // Guests: lifetime quota per guest cookie + generous salted-SHA256 IP secondary counter
  // Guest hard quota MUST fail safe on DB errors.
  if (!guestId) {
    return { allowed: false, reason: "guest_check_failed", degraded: false };
  }

  const guestDocRef = db.collection("ai_usage").doc(`guest_${guestId}`);
  const hasIp = Boolean(ip && ip !== "unknown");
  const ipHash = hasIp ? hashClientIp(ip) : null;
  const ipDocRef = ipHash ? db.collection("ai_usage").doc(`guest_ip_${ipHash}`) : null;

  try {
    const allowed = await db.runTransaction(async (tx) => {
      const guestSnap = await tx.get(guestDocRef);
      const guestCount = guestSnap.exists ? Number(guestSnap.data()?.request_count ?? 0) : 0;
      if (guestCount >= cfg.GUEST_MESSAGE_LIMIT) {
        return false;
      }

      let ipCount = 0;
      if (ipDocRef) {
        const ipSnap = await tx.get(ipDocRef);
        ipCount = ipSnap.exists ? Number(ipSnap.data()?.request_count ?? 0) : 0;
        if (ipCount >= cfg.GUEST_IP_MESSAGE_LIMIT) {
          return false;
        }
      }

      const nowIso = new Date().toISOString();
      tx.set(
        guestDocRef,
        {
          actor_key: `guest_${guestId}`,
          owner_type: "guest",
          request_count: guestCount + 1,
          updated_at: nowIso,
        },
        { merge: true }
      );

      if (ipDocRef) {
        tx.set(
          ipDocRef,
          {
            actor_key: `guest_ip_${ipHash}`,
            owner_type: "guest_ip",
            request_count: ipCount + 1,
            updated_at: nowIso,
          },
          { merge: true }
        );
      }

      return true;
    });

    if (!allowed) {
      return { allowed: false, reason: "guest_quota_exhausted", degraded };
    }
    return { allowed: true, degraded };
  } catch (err) {
    console.error("Guest AI quota check failed:", err instanceof Error ? err.message : "unknown");
    return { allowed: false, reason: "guest_check_failed", degraded: false };
  }
}

export async function refundAiUsage({
  userId,
  guestId,
  ip,
  dbOverride,
}: {
  userId: string | null;
  guestId: string | null;
  ip: string;
  dbOverride?: Firestore;
}): Promise<void> {
  const db = dbOverride ?? (isFirebaseAdminConfigured() ? getAdminDb() : null);
  if (!db) return;

  const nowIso = new Date().toISOString();

  if (userId) {
    const today = getTodayKey();
    const docRef = db.collection("ai_usage").doc(`user_${userId}_${today}`);
    try {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) return;
        const current = Number(snap.data()?.request_count ?? 0);
        if (current <= 0) return;
        tx.set(
          docRef,
          {
            request_count: Math.max(0, current - 1),
            updated_at: nowIso,
          },
          { merge: true }
        );
      });
    } catch (err) {
      console.error("User AI usage refund failed:", err instanceof Error ? err.message : "unknown");
    }
    return;
  }

  if (!guestId) return;

  const guestDocRef = db.collection("ai_usage").doc(`guest_${guestId}`);
  const hasIp = Boolean(ip && ip !== "unknown");
  const ipHash = hasIp ? hashClientIp(ip) : null;
  const ipDocRef = ipHash ? db.collection("ai_usage").doc(`guest_ip_${ipHash}`) : null;

  try {
    await db.runTransaction(async (tx) => {
      const guestSnap = await tx.get(guestDocRef);
      const guestCount = guestSnap.exists ? Number(guestSnap.data()?.request_count ?? 0) : 0;

      let ipCount = 0;
      if (ipDocRef) {
        const ipSnap = await tx.get(ipDocRef);
        ipCount = ipSnap.exists ? Number(ipSnap.data()?.request_count ?? 0) : 0;
      }

      if (guestSnap.exists && guestCount > 0) {
        tx.set(
          guestDocRef,
          {
            request_count: Math.max(0, guestCount - 1),
            updated_at: nowIso,
          },
          { merge: true }
        );
      }

      if (ipDocRef && ipCount > 0) {
        tx.set(
          ipDocRef,
          {
            request_count: Math.max(0, ipCount - 1),
            updated_at: nowIso,
          },
          { merge: true }
        );
      }
    });
  } catch (err) {
    console.error("Guest AI usage refund failed:", err instanceof Error ? err.message : "unknown");
  }
}

export async function isGuestQuotaExhausted({
  guestId,
  ip,
  dbOverride,
}: {
  guestId: string | null;
  ip: string;
  dbOverride?: Firestore;
}): Promise<boolean> {
  const cfg = getAiLimitsConfig();
  const db = dbOverride ?? (isFirebaseAdminConfigured() ? getAdminDb() : null);
  if (!db) return false;

  try {
    if (guestId) {
      const guestSnap = await db.collection("ai_usage").doc(`guest_${guestId}`).get();
      const guestCount = guestSnap.exists ? Number(guestSnap.data()?.request_count ?? 0) : 0;
      if (guestCount >= cfg.GUEST_MESSAGE_LIMIT) {
        return true;
      }
    }

    const hasIp = Boolean(ip && ip !== "unknown");
    if (hasIp) {
      const ipHash = hashClientIp(ip);
      const ipSnap = await db.collection("ai_usage").doc(`guest_ip_${ipHash}`).get();
      const ipCount = ipSnap.exists ? Number(ipSnap.data()?.request_count ?? 0) : 0;
      if (ipCount >= cfg.GUEST_IP_MESSAGE_LIMIT) {
        return true;
      }
    }

    return false;
  } catch (err) {
    console.error(
      "Guest AI quota status check failed:",
      err instanceof Error ? err.message : "unknown"
    );
    return false;
  }
}

export function estimateTokenCount(inputChars: number, outputChars: number): number {
  return Math.max(1, Math.ceil((inputChars + outputChars) / 4));
}

export async function recordEstimatedTokenUsage({
  userId,
  estimatedTokens,
  dbOverride,
}: {
  userId: string | null;
  estimatedTokens: number;
  dbOverride?: Firestore;
}): Promise<void> {
  if (estimatedTokens <= 0) return;
  const db = dbOverride ?? (isFirebaseAdminConfigured() ? getAdminDb() : null);
  if (!db) return;

  const today = getTodayKey();
  const nowIso = new Date().toISOString();

  try {
    await db
      .collection("ai_usage")
      .doc(`global_${today}`)
      .set(
        {
          actor_key: "global",
          day: today,
          estimated_tokens: FieldValue.increment(estimatedTokens),
          updated_at: nowIso,
        },
        { merge: true }
      );

    if (userId) {
      await db
        .collection("ai_usage")
        .doc(`user_${userId}_${today}`)
        .set(
          {
            actor_key: `user_${userId}`,
            day: today,
            estimated_tokens: FieldValue.increment(estimatedTokens),
            updated_at: nowIso,
          },
          { merge: true }
        );
    }
  } catch (err) {
    console.error("Token usage recording failed:", err instanceof Error ? err.message : "unknown");
  }
}
