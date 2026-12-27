"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { CatalogueMatch } from "@/lib/studio/parts/types";
import type {
  StudioBuildDoc,
  StudioProjectDoc,
  StudioVersionDoc,
} from "@/lib/studio/storage";
import { StudioProjectClient } from "./studio-project-client";

interface CachedPayload {
  project: StudioProjectDoc;
  version: StudioVersionDoc;
  catalogueByKey?: Record<string, CatalogueMatch | null>;
}

export function StudioProjectSessionFallback({ projectId }: { projectId: string }) {
  const [payload, setPayload] = useState<CachedPayload | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const raw = window.sessionStorage.getItem(`iyou_studio_proj:${projectId}`);
        if (raw) {
          const parsed = JSON.parse(raw) as CachedPayload;
          if (parsed?.project?.id === projectId && parsed?.version?.spec) {
            setPayload(parsed);
          }
        }
      } catch {
        // ignore storage parse/access errors
      } finally {
        setChecked(true);
      }
    });
    return () => {
      active = false;
    };
  }, [projectId]);

  if (payload) {
    const builds: StudioBuildDoc[] = [];
    return (
      <StudioProjectClient
        initialProject={payload.project}
        initialVersions={[payload.version]}
        initialBuilds={builds}
        initialCatalogueByKey={payload.catalogueByKey ?? {}}
      />
    );
  }

  if (!checked) {
    return (
      <div className="mx-auto max-w-[1600px] p-8 h-[600px] animate-pulse rounded-3xl bg-surface" />
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-16 text-center space-y-4">
      <h1 className="font-heading text-2xl font-bold">Project temporarily unavailable</h1>
      <p className="text-sm text-muted">
        We couldn&apos;t load this saved project right now (database read limit reached or project
        not found). You can still design new concepts in Concept Studio.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link
          href="/workspace/studio"
          className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-fg hover:opacity-90"
        >
          Back to Concept Studio
        </Link>
      </div>
    </div>
  );
}
