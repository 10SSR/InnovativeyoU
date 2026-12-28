import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getCatalogueEntryById } from "@/lib/catalogue200";
import { CatalogueDetailClient } from "@/components/catalogue/catalogue-detail-client";

async function CatalogueDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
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
