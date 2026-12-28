"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/use-auth";
import { getScopeFromUid, openHistoryItemPayload } from "@/lib/history/sync";
import {
  conceptStudioAdapter,
  type ConceptStudioViewState,
} from "@/lib/history/adapters/concept-studio";
import type { CatalogueMatch } from "@/lib/studio/parts/types";
import type {
  StudioBuildDoc,
  StudioProjectDoc,
  StudioVersionDoc,
} from "@/lib/studio/storage";
import { StudioProjectClient } from "./studio-project-client";

interface CachedPayload {
  project: StudioProjectDoc;
  version?: StudioVersionDoc;
  versions?: StudioVersionDoc[];
  activeVersionNum?: number;
  mainMode?: "drawing" | "3d";
  leftTab?: "parts" | "tree" | "params";
  mobileTab?: "drawing" | "parts" | "chat" | "3d";
  viewState?: ConceptStudioViewState;
  catalogueByKey?: Record<string, CatalogueMatch | null>;
}

export function StudioProjectSessionFallback({ projectId }: { projectId: string }) {
  const { user, loading: authLoading } = useAuth();
  const [payload, setPayload] = useState<CachedPayload | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    (async () => {
      try {
        const raw = window.sessionStorage.getItem(`iyou_studio_proj:${projectId}`);
        if (raw) {
          const parsed = JSON.parse(raw) as CachedPayload;
          if (
            parsed?.project?.id === projectId &&
            (parsed.versions?.length || parsed.version?.spec)
          ) {
            if (active) setPayload(parsed);
            return;
          }
        }
      } catch {
        // ignore storage parse/access errors
      }

      // Restore from shared History IndexedDB/Firestore (handles guest designs, offline, quota limits)
      try {
        const scope = getScopeFromUid(user?.uid);
        let opened = await openHistoryItemPayload(scope, projectId);
        if (!opened && scope !== "guest") {
          opened = await openHistoryItemPayload("guest", projectId);
        }
        if (opened && active) {
          const migrated = conceptStudioAdapter.migrate(
            opened.payload.data,
            opened.payload.schemaVersion
          );
          setPayload({
            project: migrated.project,
            versions: migrated.versions,
            activeVersionNum: migrated.activeVersionNum,
            mainMode: migrated.mainMode,
            leftTab: migrated.leftTab,
            mobileTab: migrated.mobileTab,
            viewState: migrated.viewState,
            catalogueByKey: {},
          });
        }
      } catch {
        // ignore
      } finally {
        if (active) setChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [projectId, user?.uid, authLoading]);

  if (payload) {
    const builds: StudioBuildDoc[] = [];
    const versions =
      payload.versions && payload.versions.length > 0
        ? payload.versions
        : payload.version
          ? [payload.version]
          : [];
    return (
      <StudioProjectClient
        initialProject={payload.project}
        initialVersions={versions}
        initialBuilds={builds}
        initialCatalogueByKey={payload.catalogueByKey ?? {}}
        initialTabState={{
          activeVersionNum: payload.activeVersionNum,
          mainMode: payload.mainMode,
          leftTab: payload.leftTab,
          mobileTab: payload.mobileTab,
          viewState: payload.viewState,
        }}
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
