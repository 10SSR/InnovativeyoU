import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { resolveStudioRequestAuth } from "@/lib/studio/auth-helper";
import { getStudioProjectWithVersions } from "@/lib/studio/storage";
import { attachVerifiedSkusToSpec } from "@/lib/studio/catalogue-lookup";
import { StudioProjectClient } from "@/components/studio/studio-project-client";
import { StudioProjectSessionFallback } from "@/components/studio/studio-session-fallback";

async function StudioProjectContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const { user, profile } = await resolveStudioRequestAuth();
  if (!user) {
    redirect(`/sign-in?next=/workspace/studio/${id}`);
  }

  const data = await getStudioProjectWithVersions(id, user.id);
  if (!data) {
    return <StudioProjectSessionFallback projectId={id} />;
  }

  const latestSpec = data.versions[0]?.spec;
  const enriched = latestSpec
    ? await attachVerifiedSkusToSpec(latestSpec)
    : { catalogueByKey: {} };

  return (
    <StudioProjectClient
      initialProject={data.project}
      initialVersions={data.versions}
      initialBuilds={data.builds}
      initialCatalogueByKey={enriched.catalogueByKey}
      isAdmin={profile?.role === "admin"}
    />
  );
}

export default function WorkspaceStudioProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1600px] p-8 h-[600px] animate-pulse rounded-3xl bg-surface" />}>
      <StudioProjectContent params={params} />
    </Suspense>
  );
}
