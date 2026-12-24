import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { createReportSchema, enforceCommunityRateLimit } from "@/lib/community/safety";

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in to submit a report." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  const rate = await enforceCommunityRateLimit("report", user.id);
  if (!rate.allowed) {
    return NextResponse.json({ error: rate.message }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please pick a reason for reporting." }, { status: 400 });
  }

  const db = getAdminDb();
  const doc = {
    reporterUid: user.id,
    targetPath: parsed.data.targetPath.trim(),
    targetType: parsed.data.targetType ?? "post",
    reason: parsed.data.reason,
    note: parsed.data.note.trim(),
    status: "open" as const,
    createdAt: new Date().toISOString(),
  };

  const ref = await db.collection("reports").add(doc);
  return NextResponse.json(
    { id: ref.id, message: "Thank you. Our moderation team will review this report." },
    { status: 201 }
  );
}
