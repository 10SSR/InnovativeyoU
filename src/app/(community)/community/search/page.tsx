"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BadgeCheck, Hash, Search } from "lucide-react";
import { CommunityAvatar } from "@/components/community/community-avatar";
import { PostCard } from "@/components/community/post-card";
import type { CommunityPost, PublicInnovatorSummary } from "@/types/community";

function SearchInner() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(initialQ);
  const [loading, setLoading] = useState(false);
  const [people, setPeople] = useState<PublicInnovatorSummary[]>([]);
  const [tags, setTags] = useState<{ tag: string; count: number }[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      const reset = window.setTimeout(() => {
        setPeople([]);
        setTags([]);
        setPosts([]);
        setSearched(false);
      }, 0);
      return () => window.clearTimeout(reset);
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/community/search?q=${encodeURIComponent(trimmed)}`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error("Failed");
        const data = await res.json();
        setPeople(data.people ?? []);
        setTags(data.tags ?? []);
        setPosts(data.posts ?? []);
        setSearched(true);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [query]);

  return (
    <div className="mx-auto max-w-[700px] space-y-5">
      <div className="space-y-2">
        <h1 className="font-heading text-2xl font-bold text-text">Search</h1>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people, #tags, or posts..."
            className="iyu-comm-input pl-10"
            aria-label="Search community"
            data-testid="community-search-input"
          />
        </div>
      </div>

      {loading && (
        <div className="iyu-comm-card p-6 text-center text-sm text-muted">Searching…</div>
      )}

      {!loading && searched && people.length === 0 && tags.length === 0 && posts.length === 0 && (
        <div
          className="iyu-comm-card p-8 text-center text-sm text-muted"
          data-testid="community-search-empty"
        >
          No results found for &ldquo;{query.trim()}&rdquo;.
        </div>
      )}

      {!loading && people.length > 0 && (
        <section className="iyu-comm-card space-y-2 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">People</h2>
          <ul className="space-y-2">
            {people.map((p) => (
              <li key={p.uid}>
                <Link
                  href={`/community/profile/${p.username}`}
                  className="flex items-center gap-3 rounded-xl p-2 hover:bg-surface-2"
                >
                  <CommunityAvatar src={p.photoURL} alt={p.displayName} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-sm font-semibold text-text">
                        @{p.username}
                      </span>
                      {p.verifiedBuyer && <BadgeCheck className="h-3.5 w-3.5 text-accent" />}
                    </div>
                    <p className="truncate text-xs text-muted">{p.displayName}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!loading && tags.length > 0 && (
        <section className="iyu-comm-card space-y-2 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Tags</h2>
          <div className="flex flex-wrap gap-2">
            {tags.map((t) => (
              <button
                key={t.tag}
                type="button"
                onClick={() => setQuery(t.tag)}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-border bg-surface-2 px-3 text-xs font-medium text-text hover:bg-bg"
              >
                <Hash className="h-3 w-3 text-accent" />
                {t.tag}
                <span className="text-muted">({t.count})</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!loading && posts.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Posts</h2>
          {posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </section>
      )}
    </div>
  );
}

export default function CommunitySearchPage() {
  return (
    <Suspense fallback={<div className="iyu-comm-card p-6 text-sm text-muted">Loading search…</div>}>
      <SearchInner />
    </Suspense>
  );
}
