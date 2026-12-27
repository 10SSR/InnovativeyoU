import "server-only";
import { cookies } from "next/headers";
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { isAdminEmail } from "@/lib/env";
import type { Profile } from "@/types/domain";

export async function getCurrentUserAndProfile(request?: Request): Promise<{
  user: { id: string; email: string | undefined } | null;
  profile: Profile | null;
}> {
  if (!isFirebaseAdminConfigured()) {
    return { user: null, profile: null };
  }

  const authHeader = request?.headers.get("authorization");
  const bearerToken =
    authHeader && authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : null;

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!bearerToken && !sessionCookie) {
    return { user: null, profile: null };
  }

  try {
    const adminAuth = getAdminAuth();
    const decoded = bearerToken
      ? await adminAuth.verifyIdToken(bearerToken, true)
      : await adminAuth.verifySessionCookie(sessionCookie!, true);

    // Best-effort profile lookup: if Firestore quota is exhausted or times out,
    // keep the verified Firebase user identity while leaving profile null
    // (requireAdminUser stays fail-closed without a verified admin profile).
    try {
      const adminDb = getAdminDb();
      const profileRef = adminDb.collection("profiles").doc(decoded.uid);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const snap = await Promise.race([
        profileRef.get(),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), 2500);
        }),
      ]).finally(() => {
        if (timer) clearTimeout(timer);
      });

      if (!snap) {
        return { user: { id: decoded.uid, email: decoded.email }, profile: null };
      }

      const shouldBeAdmin = isAdminEmail(decoded.email);

      if (!snap.exists) {
        const newProfile: Profile = {
          id: decoded.uid,
          email: decoded.email ?? null,
          full_name: decoded.name ?? "",
          avatar_url: decoded.picture ?? null,
          phone: null,
          role: shouldBeAdmin ? "admin" : "customer",
          tier: "free",
          created_at: new Date().toISOString(),
        };
        let writeTimer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          profileRef.set(newProfile),
          new Promise<void>((resolve) => {
            writeTimer = setTimeout(() => resolve(), 2000);
          }),
        ]).finally(() => {
          if (writeTimer) clearTimeout(writeTimer);
        });
        return { user: { id: decoded.uid, email: decoded.email }, profile: newProfile };
      }

      const profile = snap.data() as Profile;
      if (shouldBeAdmin && profile.role !== "admin") {
        await profileRef.update({ role: "admin" });
        await adminAuth.setCustomUserClaims(decoded.uid, { admin: true });
        profile.role = "admin";
      }

      return { user: { id: decoded.uid, email: decoded.email }, profile };
    } catch {
      return { user: { id: decoded.uid, email: decoded.email }, profile: null };
    }
  } catch {
    return { user: null, profile: null };
  }
}

export async function requireAdminUser() {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user || !profile || profile.role !== "admin") {
    return null;
  }
  return { user, profile };
}
