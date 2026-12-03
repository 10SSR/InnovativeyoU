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
    const adminDb = getAdminDb();
    const profileRef = adminDb.collection("profiles").doc(decoded.uid);
    const snap = await profileRef.get();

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
      await profileRef.set(newProfile);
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
