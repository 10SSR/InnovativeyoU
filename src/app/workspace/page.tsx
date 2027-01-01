import { Suspense } from "react";
import { connection } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { getFilteredProducts } from "@/lib/catalogue/queries";
import {
  computeNextBestStep,
  computeProjectHealth,
  computeUpcoming,
  type BomItemInput,
} from "@/lib/workspace/health";
import { CommandDeck, type BenchNotePreview } from "@/components/workspace/command-deck";
import type { Product, Project } from "@/types/domain";

async function raceWithTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } catch {
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function WorkspaceContent() {
  await connection();
  const { user, profile } = await getCurrentUserAndProfile();

  if (!user) {
    return (
      <CommandDeck
        isAuthenticated={false}
        firstName=""
        projects={[]}
        activeProject={null}
        health={null}
        upcoming={[]}
        benchNotes={[]}
        nextBestStep="Sign in to get rule-based next steps for your active hardware project."
      />
    );
  }

  let projects: Project[] = [];
  let bomItems: BomItemInput[] = [];
  let benchNotes: BenchNotePreview[] = [];
  let activeProject: Project | null = null;

  try {
    const db = getAdminDb();
    const snap = await raceWithTimeout(
      db.collection("projects").where("user_id", "==", user.id).get(),
      2500,
      null
    );

    if (snap) {
      projects = (snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Project[]).sort((a, b) =>
        (b.updated_at ?? "").localeCompare(a.updated_at ?? "")
      );
      activeProject = projects[0] ?? null;
    }

    if (activeProject) {
      const subRes = await raceWithTimeout(
        Promise.all([
          db.collection("project_items").where("project_id", "==", activeProject.id).get(),
          db.collection("project_notes").where("project_id", "==", activeProject.id).get(),
          getFilteredProducts({ pageSize: 100 }).catch(() => ({ products: [] as Product[] })),
        ]),
        2500,
        null
      );

      if (subRes) {
        const [itemsSnap, notesSnap, { products }] = subRes;
        const prodById = new Map<string, Product>(products.map((p) => [p.id, p]));
        bomItems = itemsSnap.docs.map((d) => {
          const data = d.data() as { product_id: string; quantity?: number };
          return {
            id: d.id,
            quantity: typeof data.quantity === "number" ? data.quantity : 1,
            product: prodById.get(data.product_id) ?? null,
          };
        });

        benchNotes = notesSnap.docs
          .map((d) => {
            const data = d.data() as { title?: string; type?: string; created_at?: string };
            return {
              id: d.id,
              projectId: activeProject!.id,
              projectName: activeProject!.name,
              title: data.title ?? "Untitled note",
              type: data.type ?? "note",
              createdAt: data.created_at ?? "",
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 4);
      }
    }
  } catch (err) {
    console.warn(
      "[workspace] Firestore read failed, rendering Command Deck fallback:",
      err instanceof Error ? err.message : err
    );
  }

  const health = computeProjectHealth(activeProject, bomItems);
  const upcoming = computeUpcoming(projects);
  const nextBestStep = computeNextBestStep(activeProject, health);
  const firstName =
    profile?.full_name?.trim().split(/\s+/)[0] ||
    user.email?.split("@")[0] ||
    "Builder";

  return (
    <CommandDeck
      isAuthenticated
      firstName={firstName}
      projects={projects}
      activeProject={activeProject}
      health={health}
      upcoming={upcoming}
      benchNotes={benchNotes}
      nextBestStep={nextBestStep}
    />
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#07090c] text-[#f3ece0] px-4 py-10 sm:px-6">
          <div className="mx-auto max-w-6xl space-y-6">
            <div className="space-y-2">
              <div className="h-4 w-36 rounded bg-white/10 animate-pulse" />
              <div className="h-8 w-72 rounded-lg bg-white/10 animate-pulse" />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="h-36 rounded-2xl border border-[#e8b04a]/20 bg-[#0e1014] animate-pulse" />
              <div className="h-36 rounded-2xl border border-[#e8b04a]/20 bg-[#0e1014] animate-pulse" />
              <div className="h-36 rounded-2xl border border-[#e8b04a]/20 bg-[#0e1014] animate-pulse" />
            </div>
            <div className="h-64 rounded-2xl border border-[#e8b04a]/20 bg-[#0e1014] animate-pulse" />
          </div>
        </div>
      }
    >
      <WorkspaceContent />
    </Suspense>
  );
}
