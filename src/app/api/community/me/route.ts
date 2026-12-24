import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  getInnovatorProfileByUid,
  syncVerifiedBuyerBadge,
} from "@/lib/community/server";
import { hasPersonalContactInfo, profileUpdateSchema } from "@/lib/community/safety";

export async function GET(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ user: null, profile: null });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ user: { id: user.id }, profile: null });
  }

  let profile = await getInnovatorProfileByUid(user.id);
  if (profile) {
    const verified = await syncVerifiedBuyerBadge(user.id).catch(() => profile!.verifiedBuyer);
    profile = { ...profile, verifiedBuyer: verified };
  }

  return NextResponse.json({
    user: { id: user.id },
    profile,
  });
}

export async function PATCH(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Community database is unavailable." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid profile fields.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (data.bio && hasPersonalContactInfo(data.bio)) {
    return NextResponse.json(
      { error: "For your safety, please do not put an email or phone number in your bio." },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  const ref = db.collection("users").doc(user.id);
  const snap = await ref.get();
  if (!snap.exists || !snap.data()?.onboarded) {
    return NextResponse.json({ error: "Please complete onboarding first." }, { status: 400 });
  }

  const updates: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };
  if (data.displayName !== undefined) updates.displayName = data.displayName.trim();
  if (data.photoURL !== undefined) updates.photoURL = data.photoURL;
  if (data.bio !== undefined) updates.bio = data.bio.trim();
  if (data.link !== undefined) {
    const trimmed = data.link.trim();
    if (trimmed && !/^https?:\/\//i.test(trimmed)) {
      return NextResponse.json(
        { error: "Link must start with https:// or http://." },
        { status: 400 }
      );
    }
    updates.link = trimmed;
  }
  if (data.interests !== undefined) updates.interests = data.interests;
  if (data.isPrivate !== undefined) updates.isPrivate = data.isPrivate;
  if (data.hideLikeCounts !== undefined) updates.hideLikeCounts = data.hideLikeCounts;

  await ref.set(updates, { merge: true });
  const updated = await getInnovatorProfileByUid(user.id);
  return NextResponse.json({ profile: updated });
}
