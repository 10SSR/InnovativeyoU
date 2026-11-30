"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Sparkles, History, ArrowRight } from "lucide-react";
import type { Product } from "@/types/domain";
import { ProductCard } from "./product-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const RECENT_KEY = "iyou-recent-searches";
const recentListeners = new Set<() => void>();
const EMPTY_RECENT: string[] = [];
let cachedRawRecent: string | null = null;
let cachedParsedRecent: string[] = EMPTY_RECENT;

function subscribeRecent(cb: () => void) {
  recentListeners.add(cb);
  return () => recentListeners.delete(cb);
}

function getRecentSnapshot(): string[] {
  if (typeof window === "undefined") return EMPTY_RECENT;
  const raw = window.localStorage.getItem(RECENT_KEY);
  if (raw === cachedRawRecent) return cachedParsedRecent;
  cachedRawRecent = raw;
  try {
    cachedParsedRecent = raw ? (JSON.parse(raw) as string[]) : EMPTY_RECENT;
  } catch {
    cachedParsedRecent = EMPTY_RECENT;
  }
  return cachedParsedRecent;
}

function getRecentServerSnapshot(): string[] {
  return EMPTY_RECENT;
}

export function SearchClient({
  initialQuery,
  initialProducts,
  initialIntent,
  didYouMean,
}: {
  initialQuery: string;
  initialProducts: Product[];
  initialIntent: {
    isIntentQuery: boolean;
    keywords: string[];
    categorySlug?: string | null;
    suggestion?: string | null;
  } | null;
  didYouMean: string | null;
}) {
  const router = useRouter();
  const [input, setInput] = useState(initialQuery);
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const recent = useSyncExternalStore(subscribeRecent, getRecentSnapshot, getRecentServerSnapshot);

  useEffect(() => {
    const trimmed = initialQuery.trim();
    if (!trimmed) return;
    try {
      const prev = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]") as string[];
      const next = [
        trimmed,
        ...prev.filter((x) => x.toLowerCase() !== trimmed.toLowerCase()),
      ].slice(0, 6);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      recentListeners.forEach((l) => l());
    } catch {
      // ignore
    }
  }, [initialQuery]);

  // Debounced instant suggestions
  useEffect(() => {
    const trimmed = input.trim();
    if (trimmed.length < 2 || trimmed === initialQuery) {
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}&suggest=1`);
        if (!res.ok) return;
        const data = await res.json();
        setSuggestions(data.products ?? []);
      } catch {
        // ignore
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [input, initialQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    setSuggestions([]);
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="space-y-8">
      <div className="relative mx-auto max-w-3xl">
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 rounded-2xl border border-border bg-surface p-2 focus-within:border-primary"
          role="search"
        >
          <Search className="ml-2 h-5 w-5 text-muted" />
          <input
            type="search"
            value={input}
            onChange={(e) => {
              const val = e.target.value;
              setInput(val);
              if (val.trim().length < 2) setSuggestions([]);
            }}
            placeholder="Search components, typos ('arduno uno'), or intent ('motor for small robot')..."
            className="h-10 flex-1 bg-transparent px-2 text-sm text-text placeholder:text-muted focus:outline-none"
          />
          <Button type="submit">Search</Button>
        </form>

        {suggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-16 z-30 rounded-2xl border border-border bg-surface p-2 shadow-xl">
            {suggestions.map((s) => (
              <Link
                key={s.id}
                href={`/products/${s.slug}`}
                className="flex items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-surface-2"
              >
                <span>{s.name}</span>
                <span className="font-mono text-xs text-muted">{s.sku}</span>
              </Link>
            ))}
          </div>
        )}

        {recent.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
            <History className="h-3.5 w-3.5" />
            <span>Recent:</span>
            {recent.map((r) => (
              <Link
                key={r}
                href={`/search?q=${encodeURIComponent(r)}`}
                className="rounded-full border border-border bg-surface px-2.5 py-0.5 hover:border-primary hover:text-primary"
              >
                {r}
              </Link>
            ))}
          </div>
        )}
      </div>

      {didYouMean && (
        <div className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm text-muted">
          Showing results including synonym{" "}
          <Link
            href={`/search?q=${encodeURIComponent(didYouMean)}`}
            className="font-medium text-primary hover:underline"
          >
            {didYouMean}
          </Link>
        </div>
      )}

      {initialIntent && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ai/40 bg-ai/10 px-4 py-3 text-sm">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-ai" />
            <span>
              AI Intent interpreted:{" "}
              {initialIntent.keywords.map((k) => (
                <Badge key={k} variant="ai" className="mr-1">
                  {k}
                </Badge>
              ))}
            </span>
          </div>
          {initialIntent.suggestion && (
            <span className="text-xs text-muted">{initialIntent.suggestion}</span>
          )}
        </div>
      )}

      {initialQuery && initialProducts.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface p-10 text-center space-y-3">
          <h2 className="font-heading text-xl font-semibold">
            No direct matches for &quot;{initialQuery}&quot;
          </h2>
          <p className="text-sm text-muted">
            Ask InnovativeyoU AI to recommend compatible components from our catalogue for your idea.
          </p>
          <Link href={`/assistant?q=${encodeURIComponent(initialQuery)}`} className="inline-block">
            <Button variant="ai">
              <Sparkles className="h-4 w-4" />
              Ask InnovativeyoU AI
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {initialProducts.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
