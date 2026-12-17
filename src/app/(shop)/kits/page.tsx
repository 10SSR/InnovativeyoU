import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import { getActiveKits } from "@/lib/catalogue/queries";
import { KitsCatalogueClient } from "@/components/shop/kits-catalogue-client";

export const metadata: Metadata = {
  title: "Project Kits",
  description: "Complete, compatibility-checked robotics, IoT, drone, and starter kits.",
};

async function KitsListContent() {
  await connection();
  const kits = await getActiveKits();
  return <KitsCatalogueClient kits={kits} />;
}

export default function KitsPage() {
  return (
    <div data-theme="kits" className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <KitsListContent />
      </Suspense>
    </div>
  );
}
