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
  return Boolean(window.localStorage.getItem(COOKIE_KEY));
}

function getServerSnapshot(): boolean {
  return true;
}

export function CookieNotice() {
  const dismissed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (dismissed) return null;

  const accept = (choice: "essential" | "all") => {
    window.localStorage.setItem(COOKIE_KEY, choice);
    listeners.forEach((l) => l());
  };

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed bottom-4 left-4 z-40 max-w-sm rounded-2xl border border-border bg-surface p-4 shadow-xl"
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
