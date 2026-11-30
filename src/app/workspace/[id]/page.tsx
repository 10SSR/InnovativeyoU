import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { getFilteredProducts } from "@/lib/catalogue/queries";
import { ProjectWorkspaceClient } from "@/components/workspace/project-workspace-client";
import type { Product, Project } from "@/types/domain";

async function ProjectDetailContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect("/sign-in?next=/workspace");

  const { id } = await params;
  const db = getAdminDb();
  const projSnap = await db.collection("projects").doc(id).get();
  if (!projSnap.exists || projSnap.data()?.user_id !== user.id) notFound();

  const project = { ...(projSnap.data() as Project), id: projSnap.id };

  const [itemsSnap, notesSnap, filesSnap, { products }] = await Promise.all([
    db.collection("project_items").where("project_id", "==", id).get(),
    db.collection("project_notes").where("project_id", "==", id).get(),
    db.collection("project_files").where("project_id", "==", id).get(),
    getFilteredProducts({ pageSize: 48 }),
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

  return (
    <ProjectWorkspaceClient
      initialProject={project}
      initialItems={items as never[]}
      initialNotes={notes as never[]}
      initialFiles={files as never[]}
      allProducts={products}
    />
  );
}

export default function ProjectDetailPage(props: { params: Promise<{ id: string }> }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <ProjectDetailContent params={props.params} />
      </Suspense>
    </div>
  );
}
