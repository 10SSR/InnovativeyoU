import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireAdminUser } from "@/lib/security/auth";
import { AdminReportsClient } from "@/components/admin/admin-reports-client";

async function AdminReportsGuard() {
  await connection();
  const admin = await requireAdminUser();
  if (!admin) {
    redirect("/");
  }
  return <AdminReportsClient />;
}

export default function AdminCommunityReportsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="font-heading text-3xl font-bold text-text">
          Community Moderation Queue
        </h1>
        <p className="text-sm text-muted">
          Review reported posts, comments, profiles, questions, and auto-flagged spam.
        </p>
      </div>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface" />}>
        <AdminReportsGuard />
      </Suspense>
    </div>
  );
}
