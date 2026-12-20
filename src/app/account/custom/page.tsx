import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import type { CustomRequest } from "@/lib/custom/types";
import { CustomRequestsClient } from "@/components/account/custom-requests-client";

async function AccountCustomContent() {
  await connection();
  const { user } = await getCurrentUserAndProfile();
  if (!user) {
    redirect("/sign-in?next=/account/custom");
  }

  let requests: CustomRequest[] = [];
  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const snap = await db
      .collection("custom_requests")
      .where("userId", "==", user.id)
      .orderBy("createdAt", "desc")
      .limit(50)
      .get();

    requests = snap.docs.map((d) => {
      const data = d.data() as CustomRequest;
      const { internalNotes: _omit, ...safe } = data;
      void _omit;
      return { ...safe, id: d.id };
    });
  }

  return <CustomRequestsClient initialRequests={requests} />;
}

export default function AccountCustomPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="h-72 rounded-2xl bg-surface animate-pulse" />}>
        <AccountCustomContent />
      </Suspense>
    </div>
  );
}
