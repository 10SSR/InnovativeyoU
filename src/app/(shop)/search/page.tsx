import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import { runSmartSearch } from "@/lib/search/query";
import { SearchClient } from "@/components/shop/search-client";

export const metadata: Metadata = {
  title: "Smart Search",
  description: "Instant typo-tolerant and AI-intent-aware search for kits and electronics components.",
};

async function SearchContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; exact?: string }>;
}) {
  await connection();
  const { q = "", exact } = await searchParams;
  const bypassTypoCorrection = exact === "1";
  const result = await runSmartSearch({
    query: q,
    bypassTypoCorrection,
  });

  return (
    <SearchClient
      key={`${q}-${exact ?? ""}`}
      initialQuery={q}
      initialExact={bypassTypoCorrection}
      initialKits={result.kits}
      initialProducts={result.products}
      initialIntent={result.intent}
      matchedIntentLabel={result.matchedIntentLabel}
      initialStepUsed={result.stepUsed}
      initialCorrectedQuery={result.correctedQuery}
      initialWasCorrected={result.wasCorrected}
      initialConfidenceLevel={result.confidenceLevel}
      initialPrefixUsed={result.prefixUsed}
      initialIsFallback={result.isFallback}
    />
  );
}

export default function SearchPage(props: {
  searchParams: Promise<{ q?: string; exact?: string }>;
}) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-6">
        <h1 className="font-heading text-3xl font-bold">Smart Component &amp; Kit Search</h1>
        <p className="mt-1 text-sm text-muted">
          Instant search-as-you-type with typo tolerance, synonyms, and complete kits first.
        </p>
      </div>
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <SearchContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
