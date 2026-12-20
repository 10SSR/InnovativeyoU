import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import type { CustomRequest } from "@/lib/custom/types";
import { AdminCustomQueue } from "@/components/admin/admin-custom-queue";

async function AdminCustomContent() {
  await connection();
  const admin = await requireAdminUser();
  if (!admin) {
    redirect("/");
  }

  let requests: CustomRequest[] = [];
  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const snap = await db
      .collection("custom_requests")
      .orderBy("createdAt", "desc")
      .limit(100)
      .get();
    requests = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as CustomRequest);
  }

  return <AdminCustomQueue initialRequests={requests} />;
}

export default function AdminCustomPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-primary mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Admin Dashboard
          </Link>
          <h1 className="font-heading text-2xl font-bold text-text">
            Custom Projects Queue
          </h1>
        </div>
      </div>
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <AdminCustomContent />
      </Suspense>
    </div>
  );
}
