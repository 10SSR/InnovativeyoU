import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import { getFilteredProducts } from "@/lib/catalogue/queries";
import { CompatibilityChecker } from "@/components/compat/compatibility-checker";

export const metadata: Metadata = {
  title: "Component Compatibility Checker",
  description:
    "Deterministic rule-based electrical compatibility checker for 3.3V/5V logic levels, current budgets, motor drivers, and pins.",
};

async function CompatContent({
  searchParams,
}: {
  searchParams: Promise<{ add?: string; from?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const { products } = await getFilteredProducts({ pageSize: 48 });

  return (
    <CompatibilityChecker
      allProducts={products}
      initialSelectedSlugs={sp.add ? [sp.add] : []}
      fromCart={sp.from === "cart"}
    />
  );
}

export default function CompatibilityPage(props: {
  searchParams: Promise<{ add?: string; from?: string }>;
}) {
  return (
    <div data-theme="checker" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-bold">Component Compatibility Checker</h1>
        <p className="mt-1 text-sm text-muted">
          Deterministic electrical checks for logic levels (3.3V vs 5V), current budgets, motor
          drivers, GPIO pins, and missing safety parts.
        </p>
      </div>
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <CompatContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
