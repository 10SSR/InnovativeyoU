"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  BadgeCheck,
  Bookmark,
  Check,
  Flag,
  Grid,
  Lock,
  MoreHorizontal,
  ShieldBan,
  VolumeX,
  Wrench,
  X,
} from "lucide-react";
import { CommunityAvatar } from "@/components/community/community-avatar";
import { useCommunity } from "@/components/community/community-context";
import { toast } from "@/components/ui/toast";
import type {
  CommunityPost,
  FollowRelationship,
  PublicInnovatorSummary,
} from "@/types/community";

interface ProfileDetail extends PublicInnovatorSummary {
  link: string;
  interests: string[];
  followersCount: number;
  followingCount: number;
  postsCount: number;
}

export default function InnovatorProfilePage() {
  const params = useParams<{ username: string }>();
  const username = params.username;
  const { isSignedIn, openReport } = useCommunity();

  const [profile, setProfile] = useState<ProfileDetail | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [canView, setCanView] = useState(false);
  const [rel, setRel] = useState<FollowRelationship | null>(null);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [savedPosts, setSavedPosts] = useState<CommunityPost[]>([]);
  const [requests, setRequests] = useState<PublicInnovatorSummary[]>([]);
  const [tab, setTab] = useState<"posts" | "projects" | "saved">("posts");
  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/community/profiles/${encodeURIComponent(username)}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setError("Innovator profile not found.");
        return;
      }
      const data = await res.json();
      setProfile(data.profile ?? null);
      setIsOwner(Boolean(data.isOwner));
      setCanView(Boolean(data.canViewContent));
      setRel(data.relationship ?? null);
      setPosts(data.posts ?? []);
      setSavedPosts(data.savedPosts ?? []);

      if (data.isOwner) {
        const reqRes = await fetch("/api/community/follow?kind=requests", { cache: "no-store" });
        if (reqRes.ok) {
          const rData = await reqRes.json();
          setRequests(rData.requests ?? []);
        }
      }
    } catch {
      setError("Could not load profile.");
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleFollowToggle = async () => {
    if (!profile) return;
    if (!isSignedIn) {
      toast("Please sign in to follow Innovators.", { type: "info" });
      return;
    }
    const unfollowing = rel?.following || rel?.pending;
    const action = unfollowing ? "unfollow" : "follow";
    try {
      const res = await fetch("/api/community/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, targetUid: profile.uid }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error || "Action failed.", { type: "error" });
        return;
      }
      await load();
    } catch {
      toast("Network error.", { type: "error" });
    }
  };

  const handleRequestDecision = async (targetUid: string, action: "accept" | "decline") => {
    try {
      const res = await fetch("/api/community/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, targetUid }),
      });
      if (!res.ok) throw new Error("Failed");
      setRequests((prev) => prev.filter((r) => r.uid !== targetUid));
      if (action === "accept") {
        setProfile((prev) =>
          prev ? { ...prev, followersCount: prev.followersCount + 1 } : prev
        );
      }
      toast(action === "accept" ? "Follow request accepted" : "Request declined", { type: "success" });
    } catch {
      toast("Could not update request.", { type: "error" });
    }
  };

  const handleSafety = async (action: "block" | "mute" | "unmute") => {
    if (!profile) return;
    setMenuOpen(false);
    try {
      const res = await fetch("/api/community/safety", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, targetUid: profile.uid }),
      });
      if (!res.ok) throw new Error("Failed");
      if (action === "block") {
        toast(`Blocked @${profile.username}`, { type: "success" });
        setError("You blocked this account.");
        setProfile(null);
      } else {
        toast(action === "mute" ? `Muted @${profile.username}` : `Unmuted @${profile.username}`, { type: "success" });
        await load();
      }
    } catch {
      toast("Could not complete action.", { type: "error" });
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[820px] space-y-6">
        <div className="iyu-comm-card h-44 animate-pulse p-6" />
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="aspect-square animate-pulse rounded-xl bg-surface-2" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="mx-auto max-w-md py-10">
        <div className="iyu-comm-card space-y-3 p-8 text-center">
          <h1 className="font-heading text-lg font-bold text-text">{error || "Not found"}</h1>
          <Link href="/community" className="iyu-comm-btn-secondary inline-flex items-center px-5 text-sm">
            Back to community
          </Link>
        </div>
      </div>
    );
  }

  const displayedPosts =
    tab === "saved"
      ? savedPosts
      : tab === "projects"
        ? posts.filter((p) => p.type === "project")
        : posts;

  return (
    <div className="mx-auto max-w-[820px] space-y-6">
      {/* Header */}
      <section className="iyu-comm-card p-5 sm:p-7" data-testid="community-profile-header">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <CommunityAvatar
            src={profile.photoURL}
            alt={profile.displayName}
            size="xl"
            verifiedBuyer={profile.verifiedBuyer}
          />

          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-xl font-bold text-text">@{profile.username}</h1>
              {profile.verifiedBuyer && (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-accent">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  Verified buyer
                </span>
              )}
              {rel?.isFriends && (
                <span
                  className="rounded-full bg-success/15 px-2.5 py-0.5 text-[11px] font-semibold text-success"
                  data-testid="community-profile-friends-badge"
                >
                  Friends
                </span>
              )}
              {profile.isPrivate && (
                <Lock className="h-4 w-4 text-muted" aria-label="Private account" />
              )}

              <div className="ml-auto flex items-center gap-2">
                {isOwner ? (
                  <Link
                    href="/community/onboarding"
                    className="iyu-comm-btn-secondary inline-flex items-center px-4 text-xs"
                    data-testid="community-profile-edit"
                  >
                    Edit profile
                  </Link>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleFollowToggle}
                      className={
                        rel?.following || rel?.pending
                          ? "iyu-comm-btn-secondary px-5 text-xs"
                          : "iyu-comm-btn-primary px-5 text-xs"
                      }
                      data-testid="community-profile-follow-btn"
                    >
                      {rel?.following ? "Following" : rel?.pending ? "Requested" : "Follow"}
                    </button>

                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setMenuOpen((v) => !v)}
                        className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-2 text-text hover:bg-bg"
                        aria-label="Profile options"
                        data-testid="community-profile-menu"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                      {menuOpen && (
                        <div className="absolute right-0 top-12 z-20 w-44 rounded-xl border border-border bg-surface p-1.5 shadow-lg">
                          <button
                            type="button"
                            onClick={() => handleSafety(rel?.mutedByViewer ? "unmute" : "mute")}
                            className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-surface-2"
                            data-testid="community-profile-mute-btn"
                          >
                            <VolumeX className="h-4 w-4" />
                            {rel?.mutedByViewer ? "Unmute" : "Mute"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSafety("block")}
                            className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-danger hover:bg-surface-2"
                            data-testid="community-profile-block-btn"
                          >
                            <ShieldBan className="h-4 w-4" />
                            Block
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              openReport({
                                targetPath: `users/${profile.uid}`,
                                targetType: "profile",
                                label: `@${profile.username}`,
                              });
                            }}
                            className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-danger hover:bg-surface-2"
                            data-testid="community-profile-report-btn"
                          >
                            <Flag className="h-4 w-4" />
                            Report
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Real counts only */}
            <div className="flex flex-wrap gap-6 text-sm">
              <span>
                <strong className="font-semibold text-text">{profile.postsCount}</strong>{" "}
                <span className="text-muted">posts</span>
              </span>
              <span>
                <strong className="font-semibold text-text">{profile.followersCount}</strong>{" "}
                <span className="text-muted">followers</span>
              </span>
              <span>
                <strong className="font-semibold text-text">{profile.followingCount}</strong>{" "}
                <span className="text-muted">following</span>
              </span>
            </div>

            <div className="space-y-1">
              <p className="font-semibold text-text">{profile.displayName}</p>
              {profile.bio && <p className="whitespace-pre-wrap text-sm text-text">{profile.bio}</p>}
              {profile.link && (
                <a
                  href={profile.link}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-block text-sm font-medium text-accent hover:underline"
                >
                  {profile.link}
                </a>
              )}
            </div>

            {profile.interests.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {profile.interests.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Follow requests inbox (owner only) */}
      {isOwner && requests.length > 0 && (
        <section
          className="iyu-comm-card space-y-3 p-4"
          data-testid="community-follow-requests"
        >
          <h2 className="text-sm font-semibold text-text">
            Follow requests ({requests.length})
          </h2>
          <ul className="space-y-2">
            {requests.map((req) => (
              <li key={req.uid} className="flex items-center justify-between gap-3">
                <Link
                  href={`/community/profile/${req.username}`}
                  className="flex min-w-0 items-center gap-2.5"
                >
                  <CommunityAvatar src={req.photoURL} alt={req.displayName} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-text">@{req.username}</p>
                    <p className="truncate text-xs text-muted">{req.displayName}</p>
                  </div>
                </Link>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleRequestDecision(req.uid, "accept")}
                    className="iyu-comm-btn-primary inline-flex min-h-[38px] items-center gap-1 px-3 text-xs"
                    data-testid={`community-request-accept-${req.username}`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRequestDecision(req.uid, "decline")}
                    className="iyu-comm-btn-secondary inline-flex min-h-[38px] items-center gap-1 px-3 text-xs"
                    data-testid={`community-request-decline-${req.username}`}
                  >
                    <X className="h-3.5 w-3.5" />
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Content area */}
      {!canView ? (
        <div
          className="iyu-comm-card flex flex-col items-center gap-3 p-10 text-center"
          data-testid="community-profile-private-gate"
        >
          <Lock className="h-9 w-9 text-muted" aria-hidden="true" />
          <h2 className="font-heading text-lg font-bold text-text">This account is private</h2>
          <p className="max-w-sm text-sm text-muted">
            Follow @{profile.username} to see their posts and project builds once approved.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex border-b border-border" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "posts"}
              onClick={() => setTab("posts")}
              className={`flex min-h-[44px] items-center gap-2 border-b-2 px-4 text-sm font-medium ${
                tab === "posts"
                  ? "border-primary text-text"
                  : "border-transparent text-muted hover:text-text"
              }`}
              data-testid="community-profile-tab-posts"
            >
              <Grid className="h-4 w-4" />
              Posts
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "projects"}
              onClick={() => setTab("projects")}
              className={`flex min-h-[44px] items-center gap-2 border-b-2 px-4 text-sm font-medium ${
                tab === "projects"
                  ? "border-primary text-text"
                  : "border-transparent text-muted hover:text-text"
              }`}
              data-testid="community-profile-tab-projects"
            >
              <Wrench className="h-4 w-4" />
              Projects
            </button>
            {isOwner && (
              <button
                type="button"
                role="tab"
                aria-selected={tab === "saved"}
                onClick={() => setTab("saved")}
                className={`flex min-h-[44px] items-center gap-2 border-b-2 px-4 text-sm font-medium ${
                  tab === "saved"
                    ? "border-primary text-text"
                    : "border-transparent text-muted hover:text-text"
                }`}
                data-testid="community-profile-tab-saved"
              >
                <Bookmark className="h-4 w-4" />
                Saved
              </button>
            )}
          </div>

          {displayedPosts.length === 0 ? (
            <div className="iyu-comm-card p-10 text-center text-sm text-muted">
              {tab === "saved" ? "You have no saved posts yet." : "No posts yet."}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
              {displayedPosts.map((post) => {
                const first = post.media?.[0];
                return (
                  <Link
                    key={post.id}
                    href={`/community/post/${post.id}`}
                    className="aspect-square overflow-hidden rounded-xl border border-border bg-surface-2"
                  >
                    {first ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={first.url}
                        alt={first.alt || post.caption.slice(0, 80) || "Post"}
                        className="h-full w-full bg-surface object-contain"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center p-4 text-center text-xs text-muted">
                        {post.caption.slice(0, 100)}
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
