import { notFound } from "next/navigation";
import { buildBriefFromIdea } from "@/lib/studio/brief";
import { buildSpecFromVariant } from "@/lib/studio/variants";
import { StudioProjectClient } from "@/components/studio/studio-project-client";
import type { StudioProjectDoc, StudioVersionDoc } from "@/lib/studio/storage";

const FAMILY_IDEAS: Record<string, string> = {
  drone: "quadcopter drone",
  car: "RC car",
  batmobile: "Batmobile styled RC car",
  tank: "modern battle tank",
  tank_ww2: "WWII tank",
  tank_light: "light recon tank",
  tank_destroyer: "tank destroyer",
  hexapod: "hexapod robot",
  arm: "robot arm",
  aircraft: "aeroplane",
  hand: "bionic hand",
  boat: "RC airboat",
};

/**
 * Dev/test-only harness that mounts the REAL StudioProjectClient + Studio3DViewer
 * for deterministic Playwright WebGL verification without mutating Firestore.
 * Strictly disabled in production builds.
 */
export default async function ViewerLabPage({
  searchParams,
}: {
  searchParams: Promise<{ family?: string; view?: string }>;
}) {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_VIEWER_LAB !== "1") {
    notFound();
  }

  const sp = await searchParams;
  const familyKey = (sp.family ?? "drone").toLowerCase();
  const idea = FAMILY_IDEAS[familyKey] ?? FAMILY_IDEAS.drone!;
  const brief = buildBriefFromIdea(idea);
  const built = buildSpecFromVariant(brief)!;
  const now = "2026-12-28T10:00:00.000Z";

  const project: StudioProjectDoc = {
    id: `lab-${familyKey}`,
    ownerUid: "viewer-lab",
    title: built.spec.title,
    status: "draft",
    currentVersion: 1,
    approvedVersion: null,
    thumbnailUrl: null,
    createdAt: now,
    updatedAt: now,
  };

  const version: StudioVersionDoc = {
    version: 1,
    spec: built.spec,
    changeNote: "Initial lab concept",
    createdBy: "planner",
    createdAt: now,
  };

  return (
    <StudioProjectClient
      initialProject={project}
      initialVersions={[version]}
      initialBuilds={[]}
      initialCatalogueByKey={{}}
      initialTabState={{
        activeVersionNum: 1,
        mainMode: sp.view === "2d" ? "drawing" : "3d",
        leftTab: "parts",
        mobileTab: sp.view === "2d" ? "drawing" : "3d",
      }}
    />
  );
}
