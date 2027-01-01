import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getActiveKits, getFilteredProducts } from "@/lib/catalogue/queries";
import { KitDetailClient } from "@/components/shop/kit-detail-client";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const kits = await getActiveKits();
  const kit = kits.find((k) => k.slug === slug);
  if (!kit) return { title: "Project Kit" };
  return {
    title: kit.name,
    description: kit.description?.slice(0, 160),
  };
}

async function KitContent({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;

  const [kits, { products }] = await Promise.all([
    getActiveKits(),
    getFilteredProducts({ pageSize: 48 }),
  ]);

  const kit = kits.find((k) => k.slug === slug);
  if (!kit) notFound();

  const familyVariants = kit.familySlug
    ? kits.filter((k) => k.familySlug === kit.familySlug)
    : [kit];

  return (
    <KitDetailClient
      kit={kit}
      items={kit.kit_items}
      swapCandidates={products}
      familyVariants={familyVariants}
    />
  );
}

export default function KitDetailPage(props: { params: Promise<{ slug: string }> }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <KitContent params={props.params} />
      </Suspense>
    </div>
  );
}
