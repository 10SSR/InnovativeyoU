"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const COOKIE_KEY = "iyou-cookie-consent";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return Boolean(window.localStorage.getItem(COOKIE_KEY));
  } catch {
    return true;
  }
}

function getServerSnapshot(): boolean {
  return true;
}

export function CookieNotice() {
  const dismissed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (dismissed) return null;

  const accept = (choice: "essential" | "all") => {
    try {
      window.localStorage.setItem(COOKIE_KEY, choice);
    } catch {
      // Ignore storage errors
    }
    listeners.forEach((l) => l());
  };

  return (
    <div
      role="region"
      aria-label="Cookie notice"
      className="fixed bottom-4 left-4 z-[90] max-w-[calc(100vw-8.75rem)] sm:max-w-xs rounded-2xl border border-border bg-surface p-3.5 shadow-xl"
    >
      <p className="text-xs text-muted leading-relaxed">
        We use essential cookies for sign-in, theme preference, and saving your list. See our{" "}
        <Link href="/legal/privacy" className="text-primary hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
      <div className="mt-2.5 flex justify-end">
        <Button size="sm" onClick={() => accept("essential")}>
          Got it
        </Button>
      </div>
    </div>
  );
}
