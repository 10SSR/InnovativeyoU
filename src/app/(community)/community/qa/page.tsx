"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, HelpCircle, MessageSquare, Plus, Sparkles, X } from "lucide-react";
import { useCommunity } from "@/components/community/community-context";
import { toast } from "@/components/ui/toast";
import type { CommunityQuestion } from "@/types/community";

function QaBoardInner() {
  const searchParams = useSearchParams();
  const { isSignedIn } = useCommunity();
  const [questions, setQuestions] = useState<CommunityQuestion[]>([]);
  const [statusFilter, setStatusFilter] = useState<"" | "open" | "solved">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [askOpen, setAskOpen] = useState(searchParams.get("ask") === "1");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : "";
      const res = await fetch(`/api/community/questions${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setQuestions(data.questions ?? []);
    } catch {
      setError("Could not load questions right now.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      toast("Please sign in to ask a question.", { type: "info" });
      return;
    }
    setSubmitting(true);
    try {
      const tags = tagsText
        .split(/[,\s]+/)
        .map((t) => t.replace(/^#/, "").trim())
        .filter(Boolean);
      const res = await fetch("/api/community/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), body: body.trim(), tags }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error || "Could not post question.", { type: "error" });
        return;
      }
      if (data.flagged) {
        toast("Question sent for moderation review.", { type: "info" });
      } else {
        toast("Question posted!", { type: "success" });
      }
      setTitle("");
      setBody("");
      setTagsText("");
      setAskOpen(false);
      await load();
    } catch {
      toast("Network error.", { type: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[780px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Q&amp;A Board</h1>
          <p className="text-sm text-muted">
            Get troubleshooting help from Innovators — or request an AI draft from IU.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAskOpen(true)}
          className="iyu-comm-btn-primary inline-flex items-center gap-2 px-5 text-sm"
          data-testid="community-qa-ask-btn"
        >
          <Plus className="h-4 w-4" />
          Ask a question
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {[
          { val: "", label: "All" },
          { val: "open", label: "Open" },
          { val: "solved", label: "Solved" },
        ].map((f) => (
          <button
            key={f.val || "all"}
            type="button"
            onClick={() => setStatusFilter(f.val as "" | "open" | "solved")}
            className={`min-h-[40px] rounded-full border px-4 text-xs font-semibold ${
              statusFilter === f.val
                ? "border-primary bg-primary text-primary-fg"
                : "border-border bg-surface text-text hover:bg-surface-2"
            }`}
            data-testid={`community-qa-filter-${f.val || "all"}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="iyu-comm-card h-28 animate-pulse p-5" />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="iyu-comm-card p-8 text-center text-sm text-danger">{error}</div>
      )}

      {!loading && !error && questions.length === 0 && (
        <div
          className="iyu-comm-card flex flex-col items-center gap-3 p-10 text-center"
          data-testid="community-qa-empty"
        >
          <HelpCircle className="h-10 w-10 text-muted" aria-hidden="true" />
          <h2 className="font-heading text-lg font-bold text-text">
            No questions yet. Be the first.
          </h2>
          <p className="text-sm text-muted">
            Stuck on wiring, sensors, or firmware? Ask the community!
          </p>
        </div>
      )}

      {!loading && !error && questions.length > 0 && (
        <div className="space-y-3" data-testid="community-qa-list">
          {questions.map((q) => (
            <Link
              key={q.id}
              href={`/community/qa/${q.id}`}
              className="iyu-comm-card block p-4 transition-colors hover:bg-surface-2/50 sm:p-5"
              data-testid={`community-qa-item-${q.id}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                {q.status === "solved" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2.5 py-0.5 text-[11px] font-semibold text-success">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Solved
                  </span>
                ) : (
                  <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                    Open
                  </span>
                )}
                {q.iuAnswerDraft && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-ai">
                    <Sparkles className="h-3 w-3" />
                    IU Draft
                  </span>
                )}
                <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted">
                  <MessageSquare className="h-3.5 w-3.5" />
                  {q.answersCount ?? 0}
                </span>
              </div>
              <h2 className="mt-2 font-heading text-base font-bold text-text">{q.title}</h2>
              <p className="mt-1 line-clamp-2 text-sm text-muted">{q.body}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>@{q.author?.username || "innovator"}</span>
                {q.tags?.map((tag) => (
                  <span key={tag} className="rounded bg-surface-2 px-2 py-0.5 text-text">
                    #{tag}
                  </span>
                ))}
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Ask Question modal */}
      {askOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ask-question-title"
          data-testid="community-qa-ask-modal"
        >
          <div className="iyu-comm-card iyu-comm-sheet-in w-full max-w-lg rounded-b-none p-5 sm:rounded-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="ask-question-title" className="font-heading text-lg font-bold text-text">
                Ask a question
              </h2>
              <button
                type="button"
                onClick={() => setAskOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-surface-2"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAsk} className="space-y-4">
              <div>
                <label htmlFor="qa-title" className="mb-1 block text-xs font-semibold text-text">
                  Title
                </label>
                <input
                  id="qa-title"
                  type="text"
                  required
                  minLength={8}
                  maxLength={180}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Why does my ESP32 brown out when the servo moves?"
                  className="iyu-comm-input"
                  data-testid="community-qa-title-input"
                />
              </div>
              <div>
                <label htmlFor="qa-body" className="mb-1 block text-xs font-semibold text-text">
                  Details
                </label>
                <textarea
                  id="qa-body"
                  required
                  minLength={15}
                  maxLength={5000}
                  rows={5}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Include wiring, power supply, code snippet, and what you tried..."
                  className="iyu-comm-input resize-none"
                  data-testid="community-qa-body-input"
                />
              </div>
              <div>
                <label htmlFor="qa-tags" className="mb-1 block text-xs font-semibold text-text">
                  Tags
                </label>
                <input
                  id="qa-tags"
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="esp32, servo, power"
                  className="iyu-comm-input"
                  data-testid="community-qa-tags-input"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAskOpen(false)}
                  className="iyu-comm-btn-secondary flex-1 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="iyu-comm-btn-primary flex-1 text-sm"
                  data-testid="community-qa-submit"
                >
                  {submitting ? "Posting…" : "Post question"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function QaBoardPage() {
  return (
    <Suspense fallback={<div className="iyu-comm-card p-6 text-sm text-muted">Loading Q&amp;A…</div>}>
      <QaBoardInner />
    </Suspense>
  );
}
