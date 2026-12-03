"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SignupGateModalProps {
  open: boolean;
  onClose: () => void;
  signUpHref: string;
  signInHref: string;
}

export function SignupGateModal({
  open,
  onClose,
  signUpHref,
  signInHref,
}: SignupGateModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const primaryActionRef = useRef<HTMLAnchorElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    // Focus the primary CTA once mounted
    const frame = requestAnimationFrame(() => {
      primaryActionRef.current?.focus();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;

        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !dialogRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !dialogRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="signup-gate-title"
        aria-describedby="signup-gate-desc"
        className="relative w-full max-w-md rounded-2xl border border-ai/30 bg-surface p-6 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign-up dialog"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-start gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-ai/30 bg-ai/15 text-ai">
            <Sparkles className="h-5 w-5" />
          </div>

          <div className="space-y-2">
            <h2
              id="signup-gate-title"
              className="font-heading text-xl font-bold text-text"
            >
              Create a free account to keep building
            </h2>
            <p id="signup-gate-desc" className="text-sm leading-relaxed text-muted">
              Your conversation and ideas will be saved, and you can pick up right where you left off.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2.5 pt-2 sm:flex-row">
            <Link
              ref={primaryActionRef}
              href={signUpHref}
              className="flex-1 focus-visible:outline-none"
            >
              <Button type="button" variant="primary" className="w-full">
                Sign up free
              </Button>
            </Link>
            <Link href={signInHref} className="flex-1 focus-visible:outline-none">
              <Button type="button" variant="secondary" className="w-full">
                Sign in
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
