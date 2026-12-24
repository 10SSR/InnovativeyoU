import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getClientIp } from "@/lib/security/rate-limit";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  computeIsMinor,
  enforceCommunityRateLimit,
  hasPersonalContactInfo,
  hashIp,
  onboardingSchema,
  validateUsernameFormat,
} from "@/lib/community/safety";
import { checkUserHasPaidOrder } from "@/lib/community/server";

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in to join the community." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Community database is unavailable." }, { status: 503 });
  }

  const ipHash = hashIp(getClientIp(request));
  const rate = await enforceCommunityRateLimit("onboarding_ip", ipHash);
  if (!rate.allowed) {
    return NextResponse.json({ error: rate.message }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please check your details and try again.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const usernameCheck = validateUsernameFormat(parsed.data.username);
  if (!usernameCheck.ok) {
    return NextResponse.json({ error: usernameCheck.error }, { status: 400 });
  }
  const username = usernameCheck.username;

  const ageCheck = computeIsMinor(parsed.data.dob);
  if (!ageCheck.ok) {
    return NextResponse.json({ error: ageCheck.error }, { status: 400 });
  }
  const isMinor = ageCheck.isMinor;

  if (parsed.data.bio && hasPersonalContactInfo(parsed.data.bio)) {
    return NextResponse.json(
      { error: "For your safety, do not include email addresses or phone numbers in your bio." },
      { status: 400 }
    );
  }

  const link = parsed.data.link?.trim() ?? "";
  if (link && !/^https?:\/\//i.test(link)) {
    return NextResponse.json(
      { error: "Website link must start with https:// or http://." },
      { status: 400 }
    );
  }

  const verifiedBuyer = await checkUserHasPaidOrder(user.id).catch(() => false);
  const db = getAdminDb();
  const userRef = db.collection("users").doc(user.id);
  const usernameRef = db.collection("usernames").doc(username);
  const now = new Date().toISOString();

  // Under 18 defaults to private account automatically
  const isPrivate = isMinor ? true : Boolean(parsed.data.isPrivate ?? false);

  try {
    const profile = await db.runTransaction(async (tx) => {
      const [existingUser, existingUsername] = await Promise.all([
        tx.get(userRef),
        tx.get(usernameRef),
      ]);

      if (existingUser.exists && existingUser.data()?.onboarded) {
        throw new Error("ALREADY_ONBOARDED");
      }

      if (existingUsername.exists && existingUsername.data()?.uid !== user.id) {
        throw new Error("USERNAME_TAKEN");
      }

      const newProfile = {
        uid: user.id,
        username,
        displayName: parsed.data.displayName.trim(),
        photoURL: parsed.data.photoURL ?? null,
        bio: parsed.data.bio?.trim() ?? "",
        link,
        interests: parsed.data.interests ?? [],
        isPrivate,
        isMinor, // Stored strictly as boolean; DOB is discarded
        hideLikeCounts: Boolean(parsed.data.hideLikeCounts ?? false),
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        verifiedBuyer,
        badges: [],
        isSuspended: false,
        onboarded: true,
        createdAt: now,
        updatedAt: now,
      };

      tx.set(usernameRef, { uid: user.id, createdAt: now });
      tx.set(userRef, newProfile, { merge: true });
      return newProfile;
    });

    return NextResponse.json({ profile }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "USERNAME_TAKEN") {
      return NextResponse.json(
        { error: "That username is already taken. Try another one." },
        { status: 409 }
      );
    }
    if (message === "ALREADY_ONBOARDED") {
      return NextResponse.json(
        { error: "Your Innovator profile is already set up." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Could not complete onboarding. Please try again." },
      { status: 500 }
    );
  }
}
