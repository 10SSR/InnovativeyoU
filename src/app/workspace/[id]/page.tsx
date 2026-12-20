import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { getFilteredProducts } from "@/lib/catalogue/queries";
import { createInitialStages, type ProjectStage } from "@/lib/workspace/stages";
import type { ProjectVersionSnapshot } from "@/lib/workspace/versions";
import type { DesignCheckConnection, PartPinProfile } from "@/lib/workspace/rules";
import { ProjectWorkspaceClient } from "@/components/workspace/project-workspace-client";
import type { Product, Project } from "@/types/domain";

async function ProjectDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ tab?: string }>;
}) {
  await connection();
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect("/sign-in?next=/workspace");

  const { id } = await params;
  const sp = searchParams ? await searchParams : {};
  const initialTab = sp.tab;
  const db = getAdminDb();
  const projRef = db.collection("projects").doc(id);
  const projSnap = await projRef.get();
  if (!projSnap.exists || projSnap.data()?.user_id !== user.id) notFound();

  const project = { ...(projSnap.data() as Project), id: projSnap.id };

  const [
    itemsSnap,
    notesSnap,
    filesSnap,
    stagesSnap,
    reqsSnap,
    risksSnap,
    lessonsSnap,
    versionsSnap,
    connectionsSnap,
    testsSnap,
    pinsSnap,
    { products },
  ] = await Promise.all([
    db.collection("project_items").where("project_id", "==", id).get(),
    db.collection("project_notes").where("project_id", "==", id).get(),
    db.collection("project_files").where("project_id", "==", id).get(),
    projRef.collection("stages").get(),
    projRef.collection("requirements").get(),
    projRef.collection("risks").get(),
    projRef.collection("lessons").get(),
    projRef.collection("versions").get(),
    projRef.collection("connections").get(),
    projRef.collection("tests").get(),
    db.collection("parts_pins").get(),
    getFilteredProducts({ pageSize: 100 }),
  ]);

  const prodById = new Map<string, Product>(products.map((p) => [p.id, p]));
  const items = itemsSnap.docs
    .map((d) => {
      const data = d.data() as { product_id: string; quantity: number; notes: string | null };
      const prod = prodById.get(data.product_id);
      return prod ? { id: d.id, ...data, products: prod } : null;
    })
    .filter(Boolean);

  const notes = notesSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as { created_at: string }) }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const files = filesSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as { created_at: string }) }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const stages: ProjectStage[] = stagesSnap.empty
    ? createInitialStages()
    : (stagesSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as ProjectStage[]).sort(
        (a, b) => a.order - b.order
      );

  const requirements = reqsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const risks = risksSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const lessons = lessonsSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as { createdAt?: string }) }))
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  const versions = (
    versionsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as ProjectVersionSnapshot[]
  ).sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

  const connections = connectionsSnap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  })) as DesignCheckConnection[];
  const tests = testsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const pinProfiles = pinsSnap.docs.map((d) => ({
    sku: d.id,
    ...d.data(),
  })) as PartPinProfile[];

  return (
    <ProjectWorkspaceClient
      initialProject={project}
      initialItems={items as never[]}
      initialNotes={notes as never[]}
      initialFiles={files as never[]}
      initialStages={stages}
      initialRequirements={requirements as never[]}
      initialRisks={risks as never[]}
      initialLessons={lessons as never[]}
      initialVersions={versions}
      initialConnections={connections}
      initialTests={tests as never[]}
      pinProfiles={pinProfiles}
      initialTab={initialTab}
      allProducts={products}
    />
  );
}

export default function ProjectDetailPage(props: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ tab?: string }>;
}) {
  return (
    <div className="min-h-screen bg-[#07090c] text-[#f3ece0] px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <Suspense fallback={<div className="h-96 rounded bg-[#0e1014] animate-pulse" />}>
          <ProjectDetailContent params={props.params} searchParams={props.searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
