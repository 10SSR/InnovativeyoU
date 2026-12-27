import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { getFilteredProducts } from "@/lib/catalogue/queries";
import { createInitialStages, type ProjectStage } from "@/lib/workspace/stages";
import type { ProjectVersionSnapshot } from "@/lib/workspace/versions";
import type { DesignCheckConnection, PartPinProfile } from "@/lib/workspace/rules";
import { ProjectWorkspaceClient } from "@/components/workspace/project-workspace-client";
import type { Product, Project } from "@/types/domain";

async function raceWithTimeout<T, F = T>(promise: Promise<T>, ms: number, fallback: F): Promise<T | F> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<F>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } catch {
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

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

  let project: Project;
  let db: ReturnType<typeof getAdminDb>;
  try {
    db = getAdminDb();
    const projRef = db.collection("projects").doc(id);
    const projSnap = await raceWithTimeout(projRef.get(), 2500, null);
    if (!projSnap) {
      throw new Error("Project read timed out");
    }
    if (!projSnap.exists || projSnap.data()?.user_id !== user.id) notFound();
    project = { ...(projSnap.data() as Project), id: projSnap.id };
  } catch (err) {
    // Re-throw Next.js redirect/notFound control errors
    if (
      err &&
      typeof err === "object" &&
      "digest" in err &&
      typeof (err as { digest?: unknown }).digest === "string" &&
      /^(NEXT_REDIRECT|NEXT_HTTP_ERROR_FALLBACK)/.test(
        (err as { digest: string }).digest
      )
    ) {
      throw err;
    }
    console.warn(
      "[workspace/[id]] Firestore read failed:",
      err instanceof Error ? err.message : err
    );
    return (
      <div className="mx-auto max-w-2xl px-6 py-16 text-center space-y-4">
        <h1 className="font-heading text-2xl font-bold">Project temporarily unavailable</h1>
        <p className="text-sm text-muted">
          We couldn&apos;t load this saved workspace project right now (database read limit reached).
          You can still open Concept Studio and workspace tools.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/workspace"
            className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-fg hover:opacity-90"
          >
            Back to Workspace
          </Link>
          <Link
            href="/workspace/studio"
            className="rounded-full border border-border px-5 py-2 text-xs font-semibold hover:bg-muted/10"
          >
            Open Concept Studio
          </Link>
        </div>
      </div>
    );
  }

  const projRef = db.collection("projects").doc(id);
  const safeGet = async <T, F>(p: Promise<T>, fallback: F): Promise<T | F> =>
    raceWithTimeout(p, 2500, fallback);

  const emptySnap = {
    docs: [] as Array<{ id: string; data: () => Record<string, unknown> }>,
    empty: true,
  };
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
    productsRes,
  ] = await Promise.all([
    safeGet(db.collection("project_items").where("project_id", "==", id).get(), emptySnap),
    safeGet(db.collection("project_notes").where("project_id", "==", id).get(), emptySnap),
    safeGet(db.collection("project_files").where("project_id", "==", id).get(), emptySnap),
    safeGet(projRef.collection("stages").get(), emptySnap),
    safeGet(projRef.collection("requirements").get(), emptySnap),
    safeGet(projRef.collection("risks").get(), emptySnap),
    safeGet(projRef.collection("lessons").get(), emptySnap),
    safeGet(projRef.collection("versions").get(), emptySnap),
    safeGet(projRef.collection("connections").get(), emptySnap),
    safeGet(projRef.collection("tests").get(), emptySnap),
    safeGet(db.collection("parts_pins").get(), emptySnap),
    safeGet(getFilteredProducts({ pageSize: 100 }), { products: [] as Product[], total: 0 }),
  ]);
  const { products } = productsRes;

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
