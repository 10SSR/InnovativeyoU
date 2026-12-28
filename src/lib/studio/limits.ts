import "server-only";
import crypto from "node:crypto";
import { hasGeminiApiKey } from "@/lib/ai/gemini-balancer";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { checkRateLimit } from "@/lib/security/rate-limit";

export interface StudioLimitsConfig {
  freeGenerationsPerUserPerDay: number;
  maxBuildsPerHour: number;
  maxRevisionsPerProjectPerDay: number;
  maxConcurrentBuildsPerUser: number;
  guestPlansPerIpPerDay: number;
  globalDailyTokenCap: number;
  creditsPerBuild: number;
  /** Optional unit prices set by admin. Null = "price not set". */
  tokenPricesPerMillion: {
    plannerInput: number | null;
    plannerOutput: number | null;
    builderInput: number | null;
    builderOutput: number | null;
    reviewerInput: number | null;
    reviewerOutput: number | null;
    currency: string;
  };
  reviewerEnabled: boolean;
}

export const DEFAULT_STUDIO_LIMITS: StudioLimitsConfig = {
  freeGenerationsPerUserPerDay: 20,
  maxBuildsPerHour: 10,
  maxRevisionsPerProjectPerDay: 40,
  maxConcurrentBuildsPerUser: 2,
  guestPlansPerIpPerDay: 6,
  globalDailyTokenCap: 2_000_000,
  creditsPerBuild: 1,
  tokenPricesPerMillion: {
    plannerInput: null,
    plannerOutput: null,
    builderInput: null,
    builderOutput: null,
    reviewerInput: null,
    reviewerOutput: null,
    currency: "INR",
  },
  reviewerEnabled: true,
};

export function hashIp(ip: string): string {
  const salt = process.env.STUDIO_IP_SALT || "iyou-studio-ip";
  return crypto.createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 24);
}

export async function getStudioLimitsConfig(): Promise<StudioLimitsConfig> {
  if (!isFirebaseAdminConfigured()) return DEFAULT_STUDIO_LIMITS;
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const snap = await Promise.race([
      getAdminDb().collection("studioConfig").doc("limits").get(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 2000);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
    if (!snap || !snap.exists) return DEFAULT_STUDIO_LIMITS;
    const data = snap.data() as Partial<StudioLimitsConfig>;
    return {
      ...DEFAULT_STUDIO_LIMITS,
      ...data,
      tokenPricesPerMillion: {
        ...DEFAULT_STUDIO_LIMITS.tokenPricesPerMillion,
        ...(data.tokenPricesPerMillion ?? {}),
      },
    };
  } catch {
    return DEFAULT_STUDIO_LIMITS;
  }
}

export async function checkGlobalDailyCap(limits: StudioLimitsConfig): Promise<{
  allowed: boolean;
  usedTokens: number;
  capTokens: number;
}> {
  if (!isFirebaseAdminConfigured()) {
    return { allowed: true, usedTokens: 0, capTokens: limits.globalDailyTokenCap };
  }
  try {
    const today = new Date().toISOString().slice(0, 10);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const snap = await Promise.race([
      getAdminDb().collection("studioUsage").where("day", "==", today).get(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 2000);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
    if (!snap) {
      return { allowed: true, usedTokens: 0, capTokens: limits.globalDailyTokenCap };
    }
    const usedTokens = snap.docs.reduce((sum, d) => {
      const t = d.data().totalTokens;
      return sum + (typeof t === "number" && Number.isFinite(t) ? t : 0);
    }, 0);
    return {
      allowed: usedTokens < limits.globalDailyTokenCap,
      usedTokens,
      capTokens: limits.globalDailyTokenCap,
    };
  } catch {
    return { allowed: true, usedTokens: 0, capTokens: limits.globalDailyTokenCap };
  }
}

export async function checkPlannerLimit(input: {
  uid: string | null;
  ipHash: string;
}): Promise<{ allowed: boolean; reason?: string; status?: number }> {
  const limits = await getStudioLimitsConfig();
  const cap = await checkGlobalDailyCap(limits);
  if (!cap.allowed) {
    return { allowed: false, reason: "Studio is resting, try later.", status: 429 };
  }

  if (!input.uid) {
    // Pure deterministic planning consumes zero AI quota; allow higher guest exploration cap locally
    const guestCap = hasGeminiApiKey()
      ? limits.guestPlansPerIpPerDay
      : Math.max(limits.guestPlansPerIpPerDay, 60);
    const ok = await checkRateLimit(`studio_guest_plan:${input.ipHash}`, guestCap, 86400);
    if (!ok) {
      return {
        allowed: false,
        reason: "Daily guest planning limit reached. Sign in to save and continue designing.",
        status: 429,
      };
    }
    return { allowed: true };
  }

  const ok = await checkRateLimit(
    `studio_user_plan:${input.uid}`,
    limits.freeGenerationsPerUserPerDay,
    86400
  );
  if (!ok) {
    return {
      allowed: false,
      reason: "Daily concept generation limit reached. Try again tomorrow.",
      status: 429,
    };
  }
  return { allowed: true };
}

export async function checkRevisionLimit(uid: string, projectId: string): Promise<{
  allowed: boolean;
  reason?: string;
}> {
  const limits = await getStudioLimitsConfig();
  const cap = await checkGlobalDailyCap(limits);
  if (!cap.allowed) {
    return { allowed: false, reason: "Studio is resting, try later." };
  }
  const ok = await checkRateLimit(
    `studio_rev:${uid}:${projectId}`,
    limits.maxRevisionsPerProjectPerDay,
    86400
  );
  if (!ok) {
    return { allowed: false, reason: "Daily revision limit reached for this project." };
  }
  return { allowed: true };
}

export async function checkBuildLimit(uid: string): Promise<{
  allowed: boolean;
  reason?: string;
}> {
  const limits = await getStudioLimitsConfig();
  const cap = await checkGlobalDailyCap(limits);
  if (!cap.allowed) {
    return { allowed: false, reason: "Studio is resting, try later." };
  }
  const hourOk = await checkRateLimit(`studio_build_hr:${uid}`, limits.maxBuildsPerHour, 3600);
  if (!hourOk) {
    return { allowed: false, reason: "Hourly 3D build limit reached. Please try again soon." };
  }
  if (isFirebaseAdminConfigured()) {
    try {
      const runningSnap = await getAdminDb()
        .collection("studioProjects")
        .where("ownerUid", "==", uid)
        .where("status", "==", "building")
        .get();
      if (runningSnap.size >= limits.maxConcurrentBuildsPerUser) {
        return {
          allowed: false,
          reason: "You already have builds running. Wait for one to finish first.",
        };
      }
    } catch {
      // Ignore if index not ready yet
    }
  }
  return { allowed: true };
}
