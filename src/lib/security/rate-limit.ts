import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  if (!isFirebaseAdminConfigured()) return true;
  try {
    const db = getAdminDb();
    const docId = key.replace(/[^a-zA-Z0-9:_-]/g, "_").slice(0, 120);
    const ref = db.collection("rate_limits").doc(docId);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const txPromise = db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const nowMs = Date.now();
      if (!snap.exists) {
        tx.set(ref, { windowStartMs: nowMs, count: 1 });
        return true;
      }

      const data = snap.data() as { windowStartMs: number; count: number };
      if (nowMs - data.windowStartMs >= windowSeconds * 1000) {
        tx.set(ref, { windowStartMs: nowMs, count: 1 });
        return true;
      }

      if (data.count >= limit) {
        return false;
      }

      tx.update(ref, { count: data.count + 1 });
      return true;
    });

    return await Promise.race([
      txPromise,
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(true), 2000);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  } catch {
    return true;
  }
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? "unknown";
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}
