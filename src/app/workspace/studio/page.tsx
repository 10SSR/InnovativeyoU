import { Suspense } from "react";
import { connection } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { listStudioProjects } from "@/lib/studio/storage";
import { ConceptStudioLanding } from "@/components/studio/concept-studio-landing";

async function StudioLandingContent() {
  await connection();
  const { user } = await getCurrentUserAndProfile();
  const projects = user ? await listStudioProjects(user.id) : [];
  return <ConceptStudioLanding isAuthenticated={Boolean(user)} initialProjects={projects} />;
}

export default function WorkspaceStudioPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl p-8 h-96 animate-pulse rounded-3xl bg-surface" />}>
      <StudioLandingContent />
    </Suspense>
  );
}
