"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { CommunityAvatar } from "@/components/community/community-avatar";
import { useCommunity } from "@/components/community/community-context";
import { toast } from "@/components/ui/toast";
import type { CommunityNotification } from "@/types/community";

const TYPE_LABEL: Record<string, string> = {
  like: "liked your post",
  comment: "commented on your post",
  reply: "replied to your comment",
  follow: "started following you",
  follow_request: "requested to follow you",
  follow_accepted: "accepted your follow request",
  mention: "mentioned you",
  answer: "answered your question",
  answer_accepted: "accepted your answer",
  moderation: "sent a moderation update",
};

export default function NotificationsPage() {
  const { isSignedIn, setUnreadCount } = useCommunity();
  const [items, setItems] = useState<CommunityNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!isSignedIn) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/community/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setItems(data.notifications ?? []);
      setUnreadCount(Number(data.unreadCount ?? 0));
    } finally {
      setLoading(false);
    }
  }, [isSignedIn, setUnreadCount]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const markAllRead = async () => {
    try {
      const res = await fetch("/api/community/notifications", { method: "PATCH" });
      if (!res.ok) throw new Error("Failed");
      const now = new Date().toISOString();
      setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? now })));
      setUnreadCount(0);
      toast("All notifications marked read", { type: "success" });
    } catch {
      toast("Could not mark notifications read.", { type: "error" });
    }
  };

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-md py-10">
        <div className="iyu-comm-card space-y-4 p-8 text-center">
          <Bell className="mx-auto h-9 w-9 text-muted" />
          <h1 className="font-heading text-lg font-bold text-text">Notifications</h1>
          <p className="text-sm text-muted">Sign in to see likes, comments, follows, and answers.</p>
          <Link
            href="/sign-in?next=/community/notifications"
            className="iyu-comm-btn-primary inline-flex items-center px-6 text-sm"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[680px] space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-heading text-2xl font-bold text-text">Notifications</h1>
        {items.some((n) => !n.readAt) && (
          <button
            type="button"
            onClick={markAllRead}
            className="iyu-comm-btn-secondary inline-flex items-center gap-1.5 px-4 text-xs"
            data-testid="community-notifications-mark-all"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </button>
        )}
      </div>

      {loading && <div className="iyu-comm-card h-48 animate-pulse p-6" />}

      {!loading && items.length === 0 && (
        <div
          className="iyu-comm-card flex flex-col items-center gap-2 p-10 text-center"
          data-testid="community-notifications-empty"
        >
          <Bell className="h-9 w-9 text-muted" />
          <p className="font-heading text-base font-bold text-text">No notifications yet</p>
          <p className="text-sm text-muted">
            When people interact with your posts or questions, you will see updates here.
          </p>
        </div>
      )}

      {!loading && items.length > 0 && (
        <ul className="iyu-comm-card divide-y divide-border overflow-hidden">
          {items.map((n) => (
            <li key={n.id}>
              <Link
                href={n.refPath || "/community"}
                className={`flex items-start gap-3 px-4 py-3.5 hover:bg-surface-2 ${
                  !n.readAt ? "bg-surface-2/60" : ""
                }`}
              >
                <CommunityAvatar
                  src={n.actor?.photoURL}
                  alt={n.actor?.displayName || "Innovator"}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-text">
                    <strong className="font-semibold">
                      @{n.actor?.username || "innovator"}
                    </strong>{" "}
                    {TYPE_LABEL[n.type] || n.type}
                  </p>
                  {n.snippet && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted">{n.snippet}</p>
                  )}
                </div>
                {!n.readAt && (
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
