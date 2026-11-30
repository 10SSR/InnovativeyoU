import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { AccountClient } from "@/components/account/account-client";
import type { Address } from "@/types/domain";

async function AccountContent() {
  await connection();
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user || !profile) {
    redirect("/sign-in?next=/account");
  }

  const db = getAdminDb();
  const snap = await db.collection("addresses").where("user_id", "==", user.id).get();
  const addresses = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Address[];

  return <AccountClient initialProfile={profile} initialAddresses={addresses} />;
}

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <AccountContent />
      </Suspense>
    </div>
  );
}
