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
      aria-label="Cookie consent"
      className="fixed bottom-4 left-4 min-[1061px]:left-[280px] z-[90] max-w-[calc(100vw-5.5rem)] sm:max-w-sm rounded-2xl border border-border bg-surface p-4 shadow-xl"
    >
      <p className="text-xs text-muted leading-relaxed">
        We use essential cookies for authentication and cart persistence. See our{" "}
        <Link href="/legal/privacy" className="text-primary hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
      <div className="mt-3 flex gap-2">
        <Button size="sm" onClick={() => accept("all")}>
          Accept
        </Button>
        <Button size="sm" variant="outline" onClick={() => accept("essential")}>
          Essential Only
        </Button>
      </div>
    </div>
  );
}
