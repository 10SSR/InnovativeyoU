"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Compass, Heart, MessageCircle, Layers, RefreshCw } from "lucide-react";
import type { CommunityPost } from "@/types/community";

export default function ExplorePage() {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ feed: "explore", limit: "24" });
      if (typeFilter) params.set("type", typeFilter);
      const res = await fetch(`/api/community/posts?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setPosts(data.posts ?? []);
    } catch {
      setError("Could not load Explore right now.");
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const filters = [
    { value: "", label: "All" },
    { value: "project", label: "Projects" },
    { value: "photo", label: "Photos" },
    { value: "teammate", label: "Teammates" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Explore</h1>
          <p className="text-sm text-muted">Public builds and updates from Innovators.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f.value || "all"}
              type="button"
              onClick={() => setTypeFilter(f.value)}
              className={`min-h-[40px] rounded-full border px-4 text-xs font-semibold ${
                typeFilter === f.value
                  ? "border-primary bg-primary text-primary-fg"
                  : "border-border bg-surface text-text hover:bg-surface-2"
              }`}
              data-testid={`community-explore-filter-${f.value || "all"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="aspect-square animate-pulse rounded-xl bg-surface-2" />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="iyu-comm-card flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm text-danger">{error}</p>
          <button
            type="button"
            onClick={load}
            className="iyu-comm-btn-secondary inline-flex items-center gap-2 px-5 text-sm"
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </button>
        </div>
      )}

      {!loading && !error && posts.length === 0 && (
        <div
          className="iyu-comm-card flex flex-col items-center gap-3 p-10 text-center"
          data-testid="community-explore-empty"
        >
          <Compass className="h-10 w-10 text-muted" aria-hidden="true" />
          <h2 className="font-heading text-lg font-bold text-text">
            No public posts yet. Be the first.
          </h2>
          <p className="text-sm text-muted">
            When Innovators publish public builds, they will appear here.
          </p>
        </div>
      )}

      {!loading && !error && posts.length > 0 && (
        <div
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3"
          data-testid="community-explore-grid"
        >
          {posts.map((post) => {
            const first = post.media?.[0];
            return (
              <Link
                key={post.id}
                href={`/community/post/${post.id}`}
                className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-surface-2"
                data-testid={`community-explore-item-${post.id}`}
              >
                {first ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={first.url}
                    alt={first.alt || post.caption.slice(0, 80) || "Post"}
                    className="h-full w-full object-contain bg-surface"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-4 text-center text-xs text-muted">
                    {post.caption.slice(0, 100)}
                  </div>
                )}
                {(post.media?.length ?? 0) > 1 && (
                  <Layers className="absolute right-2 top-2 h-4 w-4 text-white drop-shadow" />
                )}
                <div className="absolute inset-0 flex items-center justify-center gap-4 bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="inline-flex items-center gap-1 text-sm font-semibold">
                    <Heart className="h-4 w-4 fill-white" />
                    {post.likesCount}
                  </span>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold">
                    <MessageCircle className="h-4 w-4 fill-white" />
                    {post.commentsCount}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
