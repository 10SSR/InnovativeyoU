import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { WorkspaceListClient } from "@/components/workspace/workspace-list-client";
import type { Project } from "@/types/domain";

async function WorkspaceContent() {
  await connection();
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect("/sign-in?next=/workspace");

  const db = getAdminDb();
  const snap = await db.collection("projects").where("user_id", "==", user.id).get();
  const projects = (snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Project[]).sort((a, b) =>
    (b.updated_at ?? "").localeCompare(a.updated_at ?? "")
  );

  return <WorkspaceListClient initialProjects={projects} />;
}

export default function WorkspacePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <WorkspaceContent />
      </Suspense>
    </div>
  );
}
