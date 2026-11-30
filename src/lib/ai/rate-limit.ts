import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";

export interface QuotaStatus {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  tier: "guest" | "free" | "premium";
}

export async function checkAndIncrementAiQuota({
  userId,
  tier,
  ip,
}: {
  userId: string | null;
  tier: "free" | "premium" | null;
  ip: string;
}): Promise<QuotaStatus> {
  const effectiveTier: "guest" | "free" | "premium" = !userId
    ? "guest"
    : tier === "premium"
      ? "premium"
      : "free";

  const defaults = { guest_daily: 5, free_daily: 25, premium_daily: 150 };

  if (!isFirebaseAdminConfigured()) {
    return {
      allowed: true,
      used: 1,
      limit: defaults.guest_daily,
      remaining: defaults.guest_daily - 1,
      tier: effectiveTier,
    };
  }

  try {
    const db = getAdminDb();
    const cfgSnap = await db.collection("site_config").doc("ai_quotas").get();
    const quotas = {
      ...defaults,
      ...((cfgSnap.exists ? (cfgSnap.data() as Partial<typeof defaults>) : {})),
    };
    const limit =
      effectiveTier === "premium"
        ? quotas.premium_daily
        : effectiveTier === "free"
          ? quotas.free_daily
          : quotas.guest_daily;

    const actorKey = userId ? `user_${userId}` : `guest_${ip.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
    const today = new Date().toISOString().slice(0, 10);
    const docRef = db.collection("ai_usage").doc(`${actorKey}_${today}`);

    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      const current = snap.exists ? Number(snap.data()?.request_count ?? 0) : 0;

      if (current >= limit) {
        return {
          allowed: false,
          used: current,
          limit,
          remaining: 0,
          tier: effectiveTier,
        };
      }

      const nextUsed = current + 1;
      tx.set(
        docRef,
        { actor_key: actorKey, day: today, request_count: nextUsed },
        { merge: true }
      );
      return {
        allowed: true,
        used: nextUsed,
        limit,
        remaining: Math.max(0, limit - nextUsed),
        tier: effectiveTier,
      };
    });
  } catch {
    return {
      allowed: true,
      used: 1,
      limit: defaults.guest_daily,
      remaining: defaults.guest_daily - 1,
      tier: effectiveTier,
    };
  }
}
