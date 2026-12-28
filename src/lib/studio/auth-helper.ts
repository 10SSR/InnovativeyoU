import "server-only";
import { cookies } from "next/headers";
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import type { Profile } from "@/types/domain";

export interface StudioAuthResult {
  user: { id: string; email: string | undefined } | null;
  profile: Profile | null;
  hadBearerToken: boolean;
  authError: "invalid_token" | "revoked_token" | "expired_token" | null;
}

export async function withShortTimeout<T>(
  promise: Promise<T>,
  ms: number,
  fallback: T
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } catch {
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Resilient auth check for Studio API routes:
 * - Reads Authorization: Bearer <idToken> first, then __session cookie.
 * - Does NOT fail closed just because Firestore profiles/{uid} hits quota or times out.
 * - Distinguishes expired/invalid bearer tokens so routes can return a specific 401.
 */
export async function resolveStudioRequestAuth(request?: Request): Promise<StudioAuthResult> {
  const authHeader = request?.headers.get("authorization") ?? "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : null;
  const hadBearerToken = Boolean(bearerToken);

  // Explicit test-only bypass: active ONLY when NODE_ENV === "test" AND ALLOW_TEST_AUTH === "1".
  if (process.env.NODE_ENV === "test" && process.env.ALLOW_TEST_AUTH === "1") {
    const testUid = request?.headers.get("x-test-user-id");
    if (testUid) {
      return {
        user: { id: testUid, email: `${testUid}@test.local` },
        profile: null,
        hadBearerToken: false,
        authError: null,
      };
    }
  }

  if (!isFirebaseAdminConfigured()) {
    return { user: null, profile: null, hadBearerToken, authError: null };
  }

  let sessionCookie: string | undefined;
  try {
    const cookieStore = await cookies();
    sessionCookie = cookieStore.get("__session")?.value;
  } catch {
    sessionCookie = undefined;
  }

  if (!bearerToken && !sessionCookie) {
    return { user: null, profile: null, hadBearerToken: false, authError: null };
  }

  try {
    const adminAuth = getAdminAuth();
    // Allow sufficient time for first-call Google JWKS cert fetch on cold servers.
    const decoded = bearerToken
      ? await withShortTimeout(adminAuth.verifyIdToken(bearerToken), 8000, null)
      : await withShortTimeout(adminAuth.verifySessionCookie(sessionCookie!), 8000, null);

    if (!decoded) {
      return {
        user: null,
        profile: null,
        hadBearerToken,
        authError: hadBearerToken ? "invalid_token" : null,
      };
    }

    // Profile read is best-effort with short timeout so Firestore quota exhaustion never signs out a valid user
    let profile: Profile | null = null;
    try {
      const snap = await withShortTimeout(
        getAdminDb().collection("profiles").doc(decoded.uid).get(),
        2000,
        null
      );
      if (snap && snap.exists) {
        profile = snap.data() as Profile;
      }
    } catch {
      profile = null;
    }

    return {
      user: { id: decoded.uid, email: decoded.email },
      profile,
      hadBearerToken,
      authError: null,
    };
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code ?? "")
        : "";
    console.warn("[studio-auth] token verification failed:", code || (err instanceof Error ? err.message : "unknown"));
    const authError: StudioAuthResult["authError"] = /expired/i.test(code)
      ? "expired_token"
      : /revoked/i.test(code)
        ? "revoked_token"
        : "invalid_token";
    return {
      user: null,
      profile: null,
      hadBearerToken,
      authError: hadBearerToken ? authError : null,
    };
  }
}
