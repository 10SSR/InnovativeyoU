import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import { getFilteredProducts } from "@/lib/catalogue/queries";
import { BuildOwnKitClient } from "@/components/shop/build-own-kit-client";

export const metadata: Metadata = {
  title: "Build Your Own Kit",
  description: "Guided custom kit builder with live compatibility checks and slot filtering.",
};

async function BuildKitContent() {
  await connection();
  const { products } = await getFilteredProducts({ pageSize: 48 });
  return <BuildOwnKitClient products={products} />;
}

export default function BuildOwnKitPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <BuildKitContent />
      </Suspense>
    </div>
  );
}
