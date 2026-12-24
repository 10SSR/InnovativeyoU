"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BadgeCheck } from "lucide-react";
import { CommunityAvatar } from "./community-avatar";
import { useCommunity } from "./community-context";
import type { PublicInnovatorSummary } from "@/types/community";

export function SuggestedRail() {
  const { isSignedIn } = useCommunity();
  const [innovators, setInnovators] = useState<PublicInnovatorSummary[]>([]);
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    fetch("/api/community/suggestions", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { innovators: [] }))
      .then((data) => {
        if (active) setInnovators(data.innovators ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (innovators.length === 0) return null;

  const handleFollow = async (uid: string) => {
    if (!isSignedIn) return;
    setFollowedIds((prev) => new Set(prev).add(uid));
    await fetch("/api/community/follow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "follow", targetUid: uid }),
    }).catch(() => {});
  };

  return (
    <aside
      className="hidden w-[300px] shrink-0 space-y-6 lg:block"
      aria-label="Suggested Innovators"
    >
      <div className="iyu-comm-card p-4">
        <h2 className="mb-3 text-sm font-semibold text-muted">Suggested Innovators</h2>
        <ul className="space-y-3">
          {innovators.map((person) => {
            const done = followedIds.has(person.uid);
            return (
              <li key={person.uid} className="flex items-center justify-between gap-2">
                <Link
                  href={`/community/profile/${person.username}`}
                  className="flex min-w-0 items-center gap-2.5"
                >
                  <CommunityAvatar
                    src={person.photoURL}
                    alt={person.displayName}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-sm font-semibold text-text">
                        {person.username}
                      </span>
                      {person.verifiedBuyer && (
                        <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-accent" />
                      )}
                    </div>
                    <p className="truncate text-xs text-muted">{person.displayName}</p>
                  </div>
                </Link>
                {isSignedIn && (
                  <button
                    type="button"
                    onClick={() => handleFollow(person.uid)}
                    disabled={done}
                    className="min-h-[36px] shrink-0 px-2.5 text-xs font-semibold text-accent hover:underline disabled:text-muted"
                    data-testid={`community-suggest-follow-${person.username}`}
                  >
                    {done ? "Following" : "Follow"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
