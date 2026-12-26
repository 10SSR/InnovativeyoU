"use client";

import { useState } from "react";
import { Bell, Check, X } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";

const WAITLIST_CATEGORIES = [
  "Microcontrollers & Dev Boards",
  "Sensors & Modules",
  "Motors & Drivers",
  "Drones",
  "Power & Batteries",
  "Communication Modules",
  "Electronics Basics",
  "Robotics",
  "Kits & Sets",
  "Tools & Accessories",
];

interface NotifyMeFormProps {
  productIds?: string[];
  defaultCategories?: string[];
  source?: string;
  compact?: boolean;
  onSuccess?: () => void;
}

export function NotifyMeForm({
  productIds = [],
  defaultCategories = [],
  source = "shop",
  compact = false,
  onSuccess,
}: NotifyMeFormProps) {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>(defaultCategories);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "error"; text: string; unsubToken?: string } | null>(null);

  const effectiveEmail = user?.email ?? email;

  function toggleCategory(cat: string) {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  }

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setSubmitting(true);
    setStatus(null);
    try {
      const res = await fetch("/api/shop-waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: effectiveEmail,
          productIds,
          categories: selectedCategories,
          note,
          source,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ type: "error", text: data?.message ?? data?.error ?? "Could not save your request." });
        return;
      }
      setStatus({
        type: "ok",
        text: data.message ?? "We will email you once when the shop opens.",
        unsubToken: data.unsubscribeToken,
      });
      onSuccess?.();
    } catch {
      setStatus({ type: "error", text: "Network error. Please try again." });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUnsubscribe(token: string) {
    try {
      const res = await fetch(`/api/shop-waitlist?token=${encodeURIComponent(token)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      setStatus({
        type: res.ok ? "ok" : "error",
        text: data?.message ?? "Removed from waitlist.",
      });
    } catch {
      setStatus({ type: "error", text: "Could not remove right now." });
    }
  }

  if (status?.type === "ok") {
    return (
      <div
        className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-200"
        data-testid="notify-me-confirmation"
      >
        <div className="flex items-start gap-2">
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p>{status.text}</p>
            {status.unsubToken && (
              <button
                type="button"
                onClick={() => handleUnsubscribe(status.unsubToken!)}
                data-testid="notify-me-unsubscribe"
                className="mt-1.5 text-xs underline opacity-80 hover:opacity-100"
              >
                Remove my email
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3" data-testid="notify-me-form">
      {user?.email ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <span>
            Using your account email: <strong className="text-foreground">{user.email}</strong>
          </span>
          <button
            type="submit"
            disabled={submitting}
            data-testid="notify-me-one-click"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            <Bell className="h-3.5 w-3.5" />
            {submitting ? "Saving..." : "Notify me"}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            data-testid="notify-me-email"
            className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={submitting}
            data-testid="notify-me-submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            <Bell className="h-4 w-4" />
            {submitting ? "Saving..." : "Notify me"}
          </button>
        </div>
      )}

      {!compact && (
        <>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What would you buy? (optional)"
            data-testid="notify-me-note"
            maxLength={500}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
          />
          <div className="flex flex-wrap gap-1.5" data-testid="notify-me-categories">
            {WAITLIST_CATEGORIES.map((cat) => {
              const active = selectedCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className={`rounded-full border px-2.5 py-1 text-xs transition ${
                    active
                      ? "border-primary bg-primary/15 font-medium text-primary"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </>
      )}

      <p className="text-[11px] text-muted-foreground">
        We will email you once when the shop opens. No marketing spam.
      </p>

      {status?.type === "error" && (
        <p className="text-xs text-destructive" data-testid="notify-me-error">
          {status.text}
        </p>
      )}
    </form>
  );
}

interface NotifyMeButtonProps {
  productIds?: string[];
  defaultCategories?: string[];
  source?: string;
  label?: string;
  className?: string;
}

export function NotifyMeButton({
  productIds = [],
  defaultCategories = [],
  source = "product",
  label = "Notify me when it's available",
  className = "",
}: NotifyMeButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="notify-me-button"
        className={
          className ||
          "inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition hover:bg-muted"
        }
      >
        <Bell className="h-4 w-4" />
        {label}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Notify me when the shop opens"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-foreground">Notify me when it&apos;s available</h2>
                <p className="text-xs text-muted-foreground">
                  Our shop is coming soon. We will email you once when it opens.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <NotifyMeForm
              productIds={productIds}
              defaultCategories={defaultCategories}
              source={source}
            />
          </div>
        </div>
      )}
    </>
  );
}
