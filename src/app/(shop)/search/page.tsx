import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import { runSmartSearch } from "@/lib/search/query";
import { SearchClient } from "@/components/shop/search-client";

export const metadata: Metadata = {
  title: "Smart Search",
  description: "Typo-tolerant and AI-intent-aware search for electronics components.",
};

async function SearchContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await connection();
  const { q = "" } = await searchParams;
  const result = q.trim()
    ? await runSmartSearch({ query: q })
    : { products: [], intent: null, didYouMean: null };

  return (
    <SearchClient
      key={q}
      initialQuery={q}
      initialProducts={result.products}
      initialIntent={result.intent}
      didYouMean={result.didYouMean}
    />
  );
}

export default function SearchPage(props: { searchParams: Promise<{ q?: string }> }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-6">
        <h1 className="font-heading text-3xl font-bold">Smart Component Search</h1>
        <p className="mt-1 text-sm text-muted">
          Typo-tolerant, synonym-aware, and AI-intent powered.
        </p>
      </div>
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <SearchContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
