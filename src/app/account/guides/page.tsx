import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getGuideLimitsConfig } from "@/lib/guides/limits";
import { GuidesClient, type SavedGuideSummary } from "@/components/account/guides-client";

async function AccountGuidesContent() {
  await connection();
  const { user } = await getCurrentUserAndProfile();
  if (!user) {
    redirect("/sign-in?next=/account/guides");
  }

  const { DAILY_LIMIT } = getGuideLimitsConfig();
  let guides: SavedGuideSummary[] = [];
  let used = 0;

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const snap = await db
      .collection("users")
      .doc(user.id)
      .collection("guides")
      .orderBy("createdAt", "desc")
      .limit(50)
      .get();

    guides = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        guideId: String(data.guideId ?? d.id),
        title: String(data.title ?? "Untitled Guide"),
        difficulty: String(data.difficulty ?? "intermediate"),
        estimatedTime: String(data.estimatedTime ?? "N/A"),
        createdAt: String(data.createdAt ?? new Date().toISOString()),
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
      };
    });

    const day = new Date().toISOString().slice(0, 10);
    const usageSnap = await db.collection("guide_usage").doc(`${user.id}_${day}`).get();
    used = usageSnap.exists ? Number(usageSnap.data()?.count ?? 0) : 0;
  }

  return (
    <GuidesClient
      initialGuides={guides}
      remainingToday={Math.max(0, DAILY_LIMIT - used)}
      dailyLimit={DAILY_LIMIT}
    />
  );
}

export default function AccountGuidesPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="h-72 rounded-2xl bg-surface animate-pulse" />}>
        <AccountGuidesContent />
      </Suspense>
    </div>
  );
}
