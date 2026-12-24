"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Compass, Plus, RefreshCw } from "lucide-react";
import { PostCard } from "./post-card";
import { SuggestedRail } from "./suggested-rail";
import { CommunityAvatar } from "./community-avatar";
import { useCommunity } from "./community-context";
import type { CommunityPost } from "@/types/community";

export function FeedClient() {
  const { isSignedIn, profile, profileLoading, setCreateOpen, lastCreatedPostId, refreshTrigger } =
    useCommunity();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = useCallback(
    async (nextCursor?: string | null) => {
      if (nextCursor) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError(null);
      }
      try {
        const params = new URLSearchParams({ feed: isSignedIn ? "home" : "explore", limit: "12" });
        if (nextCursor) params.set("cursor", nextCursor);
        const res = await fetch(`/api/community/posts?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            typeof data.error === "string" && data.error.trim()
              ? data.error
              : "Could not load posts right now. Please try again."
          );
        }
        const incoming: CommunityPost[] = data.posts ?? [];
        setPosts((prev) => (nextCursor ? [...prev, ...incoming] : incoming));
        setCursor(data.nextCursor ?? null);
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : "Could not load posts right now. Please try again.";
        setError(msg);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [isSignedIn]
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadFeed(null);
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadFeed, lastCreatedPostId, refreshTrigger]);

  const handleMuteAuthor = (authorUid: string) => {
    setPosts((prev) => prev.filter((p) => p.authorUid !== authorUid));
  };

  return (
    <div className="flex justify-center gap-8">
      <div className="w-full max-w-[630px] space-y-5">
        {/* Stories row (matches uploaded reference layout; zero fake users) */}
        <section
          className="flex items-center gap-4 overflow-x-auto px-1 py-1.5 no-scrollbar md:iyu-comm-card md:px-4 md:py-3"
          aria-label="Stories"
        >
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="flex shrink-0 flex-col items-center gap-1.5"
            data-testid="community-stories-your-story"
          >
            <div className="relative">
              <CommunityAvatar
                src={profile?.photoURL}
                alt="Your story"
                size="lg"
                ring
              />
              <span className="absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-full border-2 border-bg bg-text text-bg">
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
              </span>
            </div>
            <span className="max-w-[74px] truncate text-xs font-medium text-text">Your story</span>
          </button>
          <p className="text-xs text-muted">
            24-hour stories arrive in Phase 2. Tap + to share a build post today.
          </p>
        </section>

        {/* Prompt signed-in users who haven't completed onboarding yet */}
        {isSignedIn && !profileLoading && !profile && (
          <div
            className="iyu-comm-card flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center"
            data-testid="community-onboarding-banner"
          >
            <div>
              <h2 className="font-heading text-base font-bold text-text">
                Finish setting up your Innovator profile
              </h2>
              <p className="text-sm text-muted">
                Pick a unique username and complete the quick age gate to start posting.
              </p>
            </div>
            <Link
              href="/community/onboarding"
              className="iyu-comm-btn-primary inline-flex shrink-0 items-center px-5 text-sm"
              data-testid="community-onboarding-banner-cta"
            >
              Set up profile
            </Link>
          </div>
        )}

        {/* Loading skeletons */}
        {loading && (
          <div className="space-y-4" data-testid="community-feed-loading">
            {[0, 1].map((i) => (
              <div key={i} className="iyu-comm-card animate-pulse space-y-3 p-4">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-surface-2" />
                  <div className="space-y-1.5">
                    <div className="h-3 w-28 rounded bg-surface-2" />
                    <div className="h-2.5 w-20 rounded bg-surface-2" />
                  </div>
                </div>
                <div className="h-64 w-full rounded-xl bg-surface-2" />
                <div className="h-3 w-2/3 rounded bg-surface-2" />
              </div>
            ))}
          </div>
        )}

        {/* Error state with retry */}
        {!loading && error && (
          <div
            className="iyu-comm-card flex flex-col items-center gap-3 p-8 text-center"
            data-testid="community-feed-error"
          >
            <p className="text-sm text-danger">{error}</p>
            <button
              type="button"
              onClick={() => loadFeed(null)}
              className="iyu-comm-btn-secondary inline-flex items-center gap-2 px-5 text-sm"
              data-testid="community-feed-retry"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        {/* Empty state (honest, zero bluff data) */}
        {!loading && !error && posts.length === 0 && (
          <div
            className="iyu-comm-card flex flex-col items-center gap-4 p-10 text-center"
            data-testid="community-feed-empty"
          >
            <Compass className="h-10 w-10 text-muted" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="font-heading text-lg font-bold text-text">
                No posts yet. Be the first.
              </h2>
              <p className="max-w-sm text-sm text-muted">
                {isSignedIn
                  ? "Follow Innovators in Explore or share your first build with the community."
                  : "Sign in to share your electronics and robotics builds or browse Explore."}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="iyu-comm-btn-primary inline-flex items-center px-5 text-sm"
                data-testid="community-feed-empty-create"
              >
                Create a post
              </button>
              <Link
                href="/community/explore"
                className="iyu-comm-btn-secondary inline-flex items-center px-5 text-sm"
                data-testid="community-feed-empty-explore"
              >
                Explore posts
              </Link>
            </div>
          </div>
        )}

        {/* Feed list */}
        {!loading && !error && posts.length > 0 && (
          <div className="space-y-5" data-testid="community-feed-list">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} onMuteAuthor={handleMuteAuthor} />
            ))}

            {cursor && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => loadFeed(cursor)}
                  disabled={loadingMore}
                  className="iyu-comm-btn-secondary px-6 text-sm"
                  data-testid="community-feed-load-more"
                >
                  {loadingMore ? "Loading…" : "Load more"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <SuggestedRail />
    </div>
  );
}
