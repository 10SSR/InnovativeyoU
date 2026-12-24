"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowBigUp,
  CheckCircle2,
  Flag,
  Loader2,
  Sparkles,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CommunityAvatar } from "@/components/community/community-avatar";
import { useCommunity } from "@/components/community/community-context";
import { toast } from "@/components/ui/toast";
import type { CommunityQuestion, QuestionAnswer } from "@/types/community";

export default function QuestionDetailPage() {
  const params = useParams<{ qid: string }>();
  const qid = params.qid;
  const { isSignedIn, firebaseUid, openReport } = useCommunity();

  const [question, setQuestion] = useState<CommunityQuestion | null>(null);
  const [answers, setAnswers] = useState<QuestionAnswer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [answerBody, setAnswerBody] = useState("");
  const [postingAnswer, setPostingAnswer] = useState(false);
  const [askingIu, setAskingIu] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/community/questions/${qid}`, { cache: "no-store" });
      if (!res.ok) {
        setError("Question not found.");
        return;
      }
      const data = await res.json();
      setQuestion(data.question ?? null);
      setAnswers(data.answers ?? []);
    } catch {
      setError("Could not load question.");
    } finally {
      setLoading(false);
    }
  }, [qid]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const handleAskIu = async () => {
    if (!isSignedIn) {
      toast("Please sign in to ask IU for a draft answer.", { type: "info" });
      return;
    }
    setAskingIu(true);
    try {
      const res = await fetch(`/api/community/questions/${qid}/ask-iu`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error || "Could not get an AI draft right now.", { type: "error" });
        return;
      }
      setQuestion((prev) =>
        prev
          ? {
              ...prev,
              iuAnswerDraft: data.iuAnswerDraft,
              iuAnswerDraftAt: data.iuAnswerDraftAt,
            }
          : prev
      );
      toast("IU draft generated.", { type: "success" });
    } catch {
      toast("Network error.", { type: "error" });
    } finally {
      setAskingIu(false);
    }
  };

  const handlePostAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      toast("Please sign in to post an answer.", { type: "info" });
      return;
    }
    if (answerBody.trim().length < 5) return;
    setPostingAnswer(true);
    try {
      const res = await fetch(`/api/community/questions/${qid}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: answerBody.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error || "Could not post answer.", { type: "error" });
        return;
      }
      if (data.flagged) {
        toast("Answer sent for moderation review.", { type: "info" });
      } else if (data.answer) {
        setAnswers((prev) => [...prev, data.answer as QuestionAnswer]);
      }
      setAnswerBody("");
    } catch {
      toast("Network error.", { type: "error" });
    } finally {
      setPostingAnswer(false);
    }
  };

  const handleAccept = async (answerId: string) => {
    try {
      const res = await fetch(`/api/community/questions/${qid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "accept", answerId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error || "Could not accept answer.", { type: "error" });
        return;
      }
      setQuestion((prev) =>
        prev ? { ...prev, status: "solved", acceptedAnswerId: answerId } : prev
      );
      toast("Marked as accepted answer!", { type: "success" });
    } catch {
      toast("Network error.", { type: "error" });
    }
  };

  const handleUpvote = async (answerId: string) => {
    if (!isSignedIn) {
      toast("Please sign in to upvote.", { type: "info" });
      return;
    }
    try {
      const res = await fetch(`/api/community/questions/${qid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "upvote", answerId }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setAnswers((prev) =>
        prev.map((a) =>
          a.id === answerId
            ? { ...a, viewerUpvoted: Boolean(data.upvoted), upvotes: Number(data.upvotes ?? a.upvotes) }
            : a
        )
      );
    } catch {
      toast("Could not update vote.", { type: "error" });
    }
  };

  const isQuestionAuthor = Boolean(question && firebaseUid === question.authorUid);

  return (
    <div className="mx-auto max-w-[780px] space-y-5">
      <Link
        href="/community/qa"
        className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-muted hover:text-text"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Q&amp;A
      </Link>

      {loading && <div className="iyu-comm-card h-64 animate-pulse p-6" />}
      {!loading && error && (
        <div className="iyu-comm-card p-8 text-center text-sm text-danger">{error}</div>
      )}

      {!loading && question && (
        <>
          <article className="iyu-comm-card space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              {question.status === "solved" ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full bg-success/15 px-3 py-0.5 text-xs font-semibold text-success"
                  data-testid="community-qa-solved-badge"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Solved
                </span>
              ) : (
                <span className="rounded-full bg-surface-2 px-3 py-0.5 text-xs font-semibold text-muted">
                  Open
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  openReport({
                    targetPath: `questions/${qid}`,
                    targetType: "question",
                    label: "question",
                  })
                }
                className="ml-auto inline-flex min-h-[36px] items-center gap-1 text-xs text-muted hover:text-danger"
                data-testid="community-qa-report-btn"
              >
                <Flag className="h-3.5 w-3.5" />
                Report
              </button>
            </div>

            <h1 className="font-heading text-2xl font-bold text-text">{question.title}</h1>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-text">
              {question.body}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
              <div className="flex items-center gap-2">
                <CommunityAvatar
                  src={question.author?.photoURL}
                  alt={question.author?.displayName || "Innovator"}
                  size="xs"
                />
                <span className="text-xs font-medium text-text">
                  @{question.author?.username || "innovator"}
                </span>
              </div>

              <button
                type="button"
                onClick={handleAskIu}
                disabled={askingIu}
                className="iyu-comm-btn-secondary inline-flex items-center gap-2 px-4 text-xs font-semibold"
                data-testid="community-qa-ask-iu-btn"
              >
                {askingIu ? (
                  <Loader2 className="h-4 w-4 animate-spin text-ai" />
                ) : (
                  <Sparkles className="h-4 w-4 text-ai" />
                )}
                {question.iuAnswerDraft ? "Refresh IU draft" : "Ask IU for a draft answer"}
              </button>
            </div>
          </article>

          {/* Distinct AI draft card — never auto-posted as an Innovator answer */}
          {question.iuAnswerDraft && (
            <section
              className="iyu-comm-card border-ai/50 bg-surface-2/50 p-5"
              data-testid="community-qa-iu-draft-card"
            >
              <div className="mb-3 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-ai" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-wide text-ai">
                  AI draft from IU. Check before you trust it.
                </span>
              </div>
              <div className="prose prose-sm max-w-none text-text dark:prose-invert">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {question.iuAnswerDraft}
                </ReactMarkdown>
              </div>
            </section>
          )}

          {/* Community answers */}
          <section className="space-y-3">
            <h2 className="font-heading text-lg font-bold text-text">
              Answers ({answers.length})
            </h2>

            {answers.length === 0 ? (
              <div className="iyu-comm-card p-6 text-center text-sm text-muted">
                No Innovator answers yet. Share your solution below!
              </div>
            ) : (
              answers.map((ans) => {
                const isAccepted = question.acceptedAnswerId === ans.id;
                return (
                  <article
                    key={ans.id}
                    className={`iyu-comm-card p-4 sm:p-5 ${
                      isAccepted ? "border-success/60" : ""
                    }`}
                    data-testid={`community-qa-answer-${ans.id}`}
                  >
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => handleUpvote(ans.id)}
                        className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl border text-xs font-semibold ${
                          ans.viewerUpvoted
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-surface-2 text-muted hover:text-text"
                        }`}
                        aria-label="Upvote answer"
                        data-testid={`community-qa-upvote-${ans.id}`}
                      >
                        <ArrowBigUp className="h-4 w-4" />
                        <span>{ans.upvotes}</span>
                      </button>
                      <div className="min-w-0 flex-1 space-y-2">
                        {isAccepted && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Accepted answer
                          </span>
                        )}
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-text">
                          {ans.body}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted">
                          <span>@{ans.author?.username || "innovator"}</span>
                          <div className="flex items-center gap-3">
                            {isQuestionAuthor && !isAccepted && (
                              <button
                                type="button"
                                onClick={() => handleAccept(ans.id)}
                                className="inline-flex min-h-[36px] items-center gap-1 font-semibold text-success hover:underline"
                                data-testid={`community-qa-accept-${ans.id}`}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Mark accepted
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                openReport({
                                  targetPath: `questions/${qid}/answers/${ans.id}`,
                                  targetType: "answer",
                                  label: "answer",
                                })
                              }
                              className="inline-flex min-h-[36px] items-center gap-1 hover:text-danger"
                            >
                              <Flag className="h-3.5 w-3.5" />
                              Report
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}

            <form onSubmit={handlePostAnswer} className="iyu-comm-card space-y-3 p-4">
              <label htmlFor="answer-body" className="block text-sm font-semibold text-text">
                Your answer
              </label>
              <textarea
                id="answer-body"
                rows={4}
                required
                minLength={5}
                maxLength={5000}
                value={answerBody}
                onChange={(e) => setAnswerBody(e.target.value)}
                placeholder="Share steps, wiring tips, or what worked for you..."
                className="iyu-comm-input resize-none"
                data-testid="community-qa-answer-input"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={postingAnswer || answerBody.trim().length < 5}
                  className="iyu-comm-btn-primary px-6 text-sm"
                  data-testid="community-qa-answer-submit"
                >
                  {postingAnswer ? "Posting…" : "Post answer"}
                </button>
              </div>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
