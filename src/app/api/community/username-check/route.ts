import { NextResponse } from "next/server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { validateUsernameFormat } from "@/lib/community/safety";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = searchParams.get("username") ?? "";
  const check = validateUsernameFormat(raw);
  if (!check.ok) {
    return NextResponse.json({ available: false, username: check.username, error: check.error });
  }

  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({
      available: false,
      username: check.username,
      error: "Availability check is temporarily unavailable.",
    });
  }

  const db = getAdminDb();
  const snap = await db.collection("usernames").doc(check.username).get();
  if (snap.exists) {
    return NextResponse.json({
      available: false,
      username: check.username,
      error: "That username is already taken.",
    });
  }

  return NextResponse.json({ available: true, username: check.username });
}
