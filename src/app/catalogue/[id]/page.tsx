import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { resolveStudioRequestAuth } from "@/lib/studio/auth-helper";
import { getCatalogueEntryById } from "@/lib/catalogue200";
import { CatalogueDetailClient } from "@/components/catalogue/catalogue-detail-client";

export const metadata = {
  title: "InnovativeyoU",
  robots: { index: false, follow: false },
};

async function CatalogueDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { user, profile } = await resolveStudioRequestAuth();
  if (!user || profile?.role !== "admin") {
    notFound();
  }
  const { id } = await params;
  const entry = getCatalogueEntryById(id);
  if (!entry) notFound();
  return <CatalogueDetailClient entry={entry} />;
}

export default function CatalogueDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1440px] px-4 py-8">
          <div className="h-[600px] animate-pulse rounded-3xl bg-surface" />
        </div>
      }
    >
      <CatalogueDetailContent params={params} />
    </Suspense>
  );
}
