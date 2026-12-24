"use client";

import { useState } from "react";
import { Flag, X } from "lucide-react";
import { REPORT_REASONS } from "@/lib/community/constants";
import { useCommunity } from "./community-context";

export function ReportModal() {
  const { reportTarget, closeReport, isSignedIn } = useCommunity();
  const [reason, setReason] = useState<string>(REPORT_REASONS[0].id);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  if (!reportTarget) return null;

  const handleClose = () => {
    setError(null);
    setDoneMessage(null);
    setNote("");
    closeReport();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setError("Please sign in to submit a report.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/community/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetPath: reportTarget.targetPath,
          targetType: reportTarget.targetType,
          reason,
          note,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not submit report.");
        return;
      }
      setDoneMessage(data.message || "Report submitted for review.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      data-testid="community-report-modal"
    >
      <div className="iyu-comm-card iyu-comm-sheet-in w-full max-w-md rounded-b-none p-5 sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flag className="h-5 w-5 text-danger" aria-hidden="true" />
            <h2 id="report-modal-title" className="font-heading text-lg font-bold">
              Report {reportTarget.label || reportTarget.targetType}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-text"
            aria-label="Close report dialog"
            data-testid="community-report-close"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {doneMessage ? (
          <div className="space-y-4 py-4 text-center">
            <p className="text-sm text-text" data-testid="community-report-success">
              {doneMessage}
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="iyu-comm-btn-primary w-full px-5 text-sm"
              data-testid="community-report-done"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-medium text-muted">
                Why are you reporting this?
              </legend>
              {REPORT_REASONS.map((r) => (
                <label
                  key={r.id}
                  className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm hover:bg-surface-2"
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={r.id}
                    checked={reason === r.id}
                    onChange={() => setReason(r.id)}
                    className="h-4 w-4 accent-primary"
                    data-testid={`community-report-reason-${r.id}`}
                  />
                  <span>{r.label}</span>
                </label>
              ))}
            </fieldset>

            <div>
              <label htmlFor="report-note" className="mb-1 block text-xs font-medium text-muted">
                Optional note
              </label>
              <textarea
                id="report-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Share extra context for our moderation team..."
                maxLength={1000}
                className="iyu-comm-input resize-none"
                data-testid="community-report-note"
              />
            </div>

            {error && (
              <p className="text-sm text-danger" role="alert" data-testid="community-report-error">
                {error}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="iyu-comm-btn-secondary flex-1 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="iyu-comm-btn-primary flex-1 text-sm"
                data-testid="community-report-submit"
              >
                {submitting ? "Sending…" : "Submit report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
