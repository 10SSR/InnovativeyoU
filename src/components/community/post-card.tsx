"use client";

import Link from "next/link";
import { useState, useRef } from "react";
import {
  BadgeCheck,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Share2,
  UserMinus,
  VolumeX,
} from "lucide-react";
import { CommunityAvatar } from "./community-avatar";
import { PartsUsedPanel } from "./parts-used-panel";
import { useCommunity } from "./community-context";
import { toast } from "@/components/ui/toast";
import type { CommunityPost } from "@/types/community";

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const days = Math.floor(hr / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function PostCard({
  post,
  onMuteAuthor,
}: {
  post: CommunityPost;
  onMuteAuthor?: (authorUid: string) => void;
}) {
  const { isSignedIn, firebaseUid, openReport } = useCommunity();
  const [liked, setLiked] = useState(Boolean(post.viewerLiked));
  const [likesCount, setLikesCount] = useState(Number(post.likesCount ?? 0));
  const [saved, setSaved] = useState(Boolean(post.viewerSaved));
  const [following, setFollowing] = useState(Boolean(post.viewerFollowsAuthor));
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mediaIdx, setMediaIdx] = useState(0);
  const [showLikeOverlay, setShowLikeOverlay] = useState(false);
  const lastTapRef = useRef<number>(0);

  const author = post.author;
  const isOwn = firebaseUid === post.authorUid;
  const mediaList = post.media ?? [];
  const currentMedia = mediaList[mediaIdx];
  const captionLong = post.caption.length > 140;

  const toggleLike = async (forceLike = false) => {
    if (!isSignedIn) {
      toast("Please sign in to like posts.", { type: "info" });
      return;
    }
    if (forceLike && liked) return;
    const prevLiked = liked;
    const prevCount = likesCount;
    setLiked(!prevLiked);
    setLikesCount(Math.max(0, prevCount + (prevLiked ? -1 : 1)));

    try {
      const res = await fetch(`/api/community/posts/${post.id}/like`, { method: "POST" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setLiked(Boolean(data.liked));
      setLikesCount(Number(data.likesCount ?? 0));
    } catch {
      setLiked(prevLiked);
      setLikesCount(prevCount);
      toast("Could not update like. Please try again.", { type: "error" });
    }
  };

  const handleMediaDoubleTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      setShowLikeOverlay(true);
      setTimeout(() => setShowLikeOverlay(false), 700);
      void toggleLike(true);
    }
    lastTapRef.current = now;
  };

  const toggleSave = async () => {
    if (!isSignedIn) {
      toast("Please sign in to save posts.", { type: "info" });
      return;
    }
    const prevSaved = saved;
    setSaved(!prevSaved);
    try {
      const res = await fetch(`/api/community/posts/${post.id}/save`, { method: "POST" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setSaved(Boolean(data.saved));
    } catch {
      setSaved(prevSaved);
      toast("Could not save post.", { type: "error" });
    }
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/community/post/${post.id}`;
    setMenuOpen(false);
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied to clipboard", { type: "success" });
    } catch {
      toast(url, { type: "info" });
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/community/post/${post.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: author ? `${author.displayName} on Innovators` : "InnovativeyoU Community",
          text: post.caption.slice(0, 120),
          url,
        });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    await handleCopyLink();
  };

  const handleMute = async () => {
    setMenuOpen(false);
    if (!isSignedIn) return;
    try {
      const res = await fetch("/api/community/safety", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mute", targetUid: post.authorUid }),
      });
      if (!res.ok) throw new Error("Failed");
      toast(`Muted @${author?.username || "innovator"}`, { type: "success" });
      onMuteAuthor?.(post.authorUid);
    } catch {
      toast("Could not mute user.", { type: "error" });
    }
  };

  const handleUnfollow = async () => {
    setMenuOpen(false);
    if (!isSignedIn) return;
    try {
      const res = await fetch("/api/community/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unfollow", targetUid: post.authorUid }),
      });
      if (!res.ok) throw new Error("Failed");
      setFollowing(false);
      toast(`Unfollowed @${author?.username || "innovator"}`, { type: "success" });
    } catch {
      toast("Could not unfollow.", { type: "error" });
    }
  };

  const typeLabel: Record<string, string> = {
    project: "Project",
    buildlog: "Build log",
    demo: "Demo",
    teammate: "Looking for teammates",
  };

  return (
    <article
      className="iyu-comm-card overflow-hidden"
      data-testid={`community-post-card-${post.id}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link href={author ? `/community/profile/${author.username}` : "/community"}>
            <CommunityAvatar
              src={author?.photoURL}
              alt={author?.displayName || "Innovator"}
              size="sm"
            />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Link
                href={author ? `/community/profile/${author.username}` : "/community"}
                className="truncate text-sm font-semibold text-text hover:underline"
              >
                {author?.username || "innovator"}
              </Link>
              {author?.verifiedBuyer && (
                <BadgeCheck
                  className="h-4 w-4 shrink-0 text-accent"
                  aria-label="Verified Buyer"
                />
              )}
              {post.isDemo && (
                <span className="rounded bg-warning/20 px-1.5 py-0.5 text-[10px] font-bold text-warning">
                  DEMO
                </span>
              )}
              {post.type !== "photo" && typeLabel[post.type] && (
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-muted">
                  {typeLabel[post.type]}
                </span>
              )}
            </div>
            <p className="truncate text-xs text-muted">{author?.displayName}</p>
          </div>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-text"
            aria-label="Post options"
            aria-expanded={menuOpen}
            data-testid={`community-post-menu-${post.id}`}
          >
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 top-11 z-20 w-48 rounded-xl border border-border bg-surface p-1.5 shadow-lg"
              role="menu"
            >
              {!isOwn && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    openReport({
                      targetPath: `posts/${post.id}`,
                      targetType: "post",
                      label: "post",
                    });
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-danger hover:bg-surface-2"
                  data-testid={`community-post-report-${post.id}`}
                >
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  Report
                </button>
              )}
              {!isOwn && isSignedIn && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleMute}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-text hover:bg-surface-2"
                  data-testid={`community-post-mute-${post.id}`}
                >
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                  Mute
                </button>
              )}
              {!isOwn && following && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleUnfollow}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-text hover:bg-surface-2"
                  data-testid={`community-post-unfollow-${post.id}`}
                >
                  <UserMinus className="h-4 w-4" aria-hidden="true" />
                  Unfollow
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={handleCopyLink}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-text hover:bg-surface-2"
                data-testid={`community-post-copy-link-${post.id}`}
              >
                <Link2 className="h-4 w-4" aria-hidden="true" />
                Copy link
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Media (crop-free, double-tap to like, swipeable carousel dots) */}
      {currentMedia && (
        <div
          className="relative flex items-center justify-center bg-surface-2"
          onClick={handleMediaDoubleTap}
        >
          {currentMedia.kind === "video" ? (
            <video
              src={currentMedia.url}
              controls
              playsInline
              className="max-h-[600px] w-full object-contain"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentMedia.url}
              alt={currentMedia.alt || post.caption.slice(0, 100) || "Community build photo"}
              className="max-h-[600px] w-full object-contain"
              loading="lazy"
            />
          )}

          {showLikeOverlay && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Heart className="iyu-comm-like-overlay h-20 w-20 fill-danger text-danger drop-shadow-md" />
            </div>
          )}

          {mediaList.length > 1 && (
            <>
              {mediaIdx > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMediaIdx((i) => i - 1);
                  }}
                  className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface/80 text-text hover:bg-surface"
                  aria-label="Previous image"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}
              {mediaIdx < mediaList.length - 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMediaIdx((i) => i + 1);
                  }}
                  className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface/80 text-text hover:bg-surface"
                  aria-label="Next image"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1">
                {mediaList.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`View image ${idx + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMediaIdx(idx);
                    }}
                    className={`h-2 w-2 rounded-full transition-opacity ${
                      idx === mediaIdx ? "bg-white opacity-100" : "bg-white/50 opacity-70"
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Action row */}
      <div className="flex items-center justify-between px-2 pt-1.5 sm:px-3">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => toggleLike(false)}
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2"
            aria-label={liked ? "Unlike post" : "Like post"}
            aria-pressed={liked}
            data-testid={`community-post-like-${post.id}`}
          >
            <Heart
              className={`h-6 w-6 ${liked ? "fill-danger text-danger" : "text-text"}`}
              aria-hidden="true"
            />
          </button>
          <Link
            href={`/community/post/${post.id}#comments`}
            className="flex h-11 w-11 items-center justify-center rounded-full text-text hover:bg-surface-2"
            aria-label="Comments"
            data-testid={`community-post-comment-${post.id}`}
          >
            <MessageCircle className="h-6 w-6" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={handleShare}
            className="flex h-11 w-11 items-center justify-center rounded-full text-text hover:bg-surface-2"
            aria-label="Share post"
            data-testid={`community-post-share-${post.id}`}
          >
            <Share2 className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={toggleSave}
          className="flex h-11 w-11 items-center justify-center rounded-full text-text hover:bg-surface-2"
          aria-label={saved ? "Remove from saved" : "Save post"}
          aria-pressed={saved}
          data-testid={`community-post-save-${post.id}`}
        >
          <Bookmark
            className={`h-6 w-6 ${saved ? "fill-text text-text" : "text-text"}`}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Meta & caption */}
      <div className="space-y-1.5 px-3 pb-3 sm:px-4">
        <p className="text-sm font-semibold text-text" data-testid={`community-post-likes-${post.id}`}>
          {likesCount} {likesCount === 1 ? "like" : "likes"}
        </p>

        {post.caption && (
          <p className="text-sm leading-relaxed text-text">
            <Link
              href={author ? `/community/profile/${author.username}` : "/community"}
              className="mr-1.5 font-semibold hover:underline"
            >
              {author?.username || "innovator"}
            </Link>
            <span className="whitespace-pre-wrap">
              {captionLong && !expanded ? `${post.caption.slice(0, 140)}…` : post.caption}
            </span>
            {captionLong && !expanded && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="ml-1 font-medium text-muted hover:text-text"
              >
                more
              </button>
            )}
          </p>
        )}

        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {post.tags.map((tag) => (
              <Link
                key={tag}
                href={`/community/search?q=${encodeURIComponent(tag)}`}
                className="text-xs font-medium text-accent hover:underline"
              >
                #{tag}
              </Link>
            ))}
          </div>
        )}

        {post.commentsCount > 0 && (
          <Link
            href={`/community/post/${post.id}#comments`}
            className="block pt-0.5 text-sm text-muted hover:text-text"
          >
            View all {post.commentsCount} {post.commentsCount === 1 ? "comment" : "comments"}
          </Link>
        )}

        <time
          dateTime={post.createdAt}
          className="block text-[11px] uppercase tracking-wide text-muted"
        >
          {formatRelativeTime(post.createdAt)}
        </time>
      </div>

      {/* Parts used (live catalogue prices) */}
      {post.type === "project" && post.resolvedParts && post.resolvedParts.length > 0 && (
        <PartsUsedPanel parts={post.resolvedParts} postId={post.id} />
      )}
    </article>
  );
}
