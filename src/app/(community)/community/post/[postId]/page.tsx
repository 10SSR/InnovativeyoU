"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, Flag, Reply, Send } from "lucide-react";
import { PostCard } from "@/components/community/post-card";
import { CommunityAvatar } from "@/components/community/community-avatar";
import { useCommunity } from "@/components/community/community-context";
import { toast } from "@/components/ui/toast";
import type { CommunityPost, PostComment } from "@/types/community";

export default function PostDetailPage() {
  const params = useParams<{ postId: string }>();
  const postId = params.postId;
  const { isSignedIn, openReport } = useCommunity();

  const [post, setPost] = useState<CommunityPost | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [postRes, commentsRes] = await Promise.all([
        fetch(`/api/community/posts/${postId}`, { cache: "no-store" }),
        fetch(`/api/community/posts/${postId}/comments`, { cache: "no-store" }),
      ]);
      if (!postRes.ok) {
        setError("Post not found or unavailable.");
        return;
      }
      const postData = await postRes.json();
      setPost(postData.post ?? null);
      if (commentsRes.ok) {
        const cData = await commentsRes.json();
        setComments(cData.comments ?? []);
      }
    } catch {
      setError("Could not load post.");
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      toast("Please sign in to comment.", { type: "info" });
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/community/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          parentId: replyTo ? replyTo.parentId ?? replyTo.id : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error || "Could not post comment.", { type: "error" });
        return;
      }
      if (data.flagged) {
        toast("Your comment was sent to moderation review.", { type: "info" });
      } else if (data.comment) {
        setComments((prev) => [...prev, data.comment as PostComment]);
      }
      setText("");
      setReplyTo(null);
    } catch {
      toast("Network error. Please try again.", { type: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  const topLevel = comments.filter((c) => !c.parentId);
  const repliesByParent = new Map<string, PostComment[]>();
  for (const c of comments) {
    if (c.parentId) {
      const list = repliesByParent.get(c.parentId) ?? [];
      list.push(c);
      repliesByParent.set(c.parentId, list);
    }
  }

  return (
    <div className="mx-auto max-w-[630px] space-y-5">
      <Link
        href="/community"
        className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-muted hover:text-text"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to feed
      </Link>

      {loading && <div className="iyu-comm-card h-80 animate-pulse p-6" />}

      {!loading && error && (
        <div className="iyu-comm-card p-8 text-center text-sm text-danger">{error}</div>
      )}

      {!loading && post && (
        <>
          <PostCard post={post} />

          <section id="comments" className="iyu-comm-card space-y-4 p-4">
            <h2 className="font-heading text-base font-bold text-text">
              Comments ({comments.length})
            </h2>

            {topLevel.length === 0 ? (
              <p className="text-sm text-muted">No comments yet. Start the conversation.</p>
            ) : (
              <ul className="space-y-4">
                {topLevel.map((comment) => {
                  const replies = repliesByParent.get(comment.id) ?? [];
                  return (
                    <li key={comment.id} className="space-y-2">
                      <div className="flex items-start gap-2.5">
                        <CommunityAvatar
                          src={comment.author?.photoURL}
                          alt={comment.author?.displayName || "Innovator"}
                          size="xs"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-text">
                            <Link
                              href={`/community/profile/${comment.author?.username || ""}`}
                              className="mr-1.5 font-semibold hover:underline"
                            >
                              {comment.author?.username || "innovator"}
                            </Link>
                            <span className="whitespace-pre-wrap">{comment.text}</span>
                          </p>
                          <div className="mt-1 flex items-center gap-3 text-xs text-muted">
                            <button
                              type="button"
                              onClick={() => setReplyTo(comment)}
                              className="inline-flex min-h-[32px] items-center gap-1 hover:text-text"
                              data-testid={`community-comment-reply-${comment.id}`}
                            >
                              <Reply className="h-3.5 w-3.5" />
                              Reply
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openReport({
                                  targetPath: `posts/${postId}/comments/${comment.id}`,
                                  targetType: "comment",
                                  label: "comment",
                                })
                              }
                              className="inline-flex min-h-[32px] items-center gap-1 hover:text-danger"
                              data-testid={`community-comment-report-${comment.id}`}
                            >
                              <Flag className="h-3.5 w-3.5" />
                              Report
                            </button>
                          </div>
                        </div>
                      </div>

                      {replies.length > 0 && (
                        <ul className="ml-9 space-y-2 border-l border-border pl-3">
                          {replies.map((reply) => (
                            <li key={reply.id} className="flex items-start gap-2">
                              <CommunityAvatar
                                src={reply.author?.photoURL}
                                alt={reply.author?.displayName || "Innovator"}
                                size="xs"
                              />
                              <p className="text-sm text-text">
                                <Link
                                  href={`/community/profile/${reply.author?.username || ""}`}
                                  className="mr-1.5 font-semibold hover:underline"
                                >
                                  {reply.author?.username || "innovator"}
                                </Link>
                                <span className="whitespace-pre-wrap">{reply.text}</span>
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <form onSubmit={submitComment} className="space-y-2 border-t border-border pt-3">
              {replyTo && (
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Replying to @{replyTo.author?.username}</span>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    className="font-medium hover:text-text"
                  >
                    Cancel
                  </button>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={isSignedIn ? "Add a comment…" : "Sign in to comment"}
                  maxLength={1000}
                  className="iyu-comm-input flex-1"
                  data-testid="community-comment-input"
                />
                <button
                  type="submit"
                  disabled={submitting || !text.trim()}
                  className="iyu-comm-btn-primary inline-flex min-w-[44px] items-center justify-center px-4"
                  aria-label="Post comment"
                  data-testid="community-comment-submit"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
