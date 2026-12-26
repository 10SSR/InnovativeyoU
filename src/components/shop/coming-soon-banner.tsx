"use client";

import Link from "next/link";
import { Clock, ListChecks } from "lucide-react";
import { SHOP_COMING_SOON_BANNER } from "@/lib/shop-mode";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { NotifyMeForm } from "@/components/shop/notify-me-button";

export function ComingSoonBanner({
  showNotifyForm = false,
  source = "shop",
}: {
  showNotifyForm?: boolean;
  source?: string;
}) {
  const live = useIsShopLive();
  if (live) return null;

  return (
    <div
      data-testid="shop-coming-soon-banner"
      className="mb-6 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">{SHOP_COMING_SOON_BANNER}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Browse photos and specs, save items to your personal parts list, or join the launch
              waitlist below.
            </p>
          </div>
        </div>
        <Link
          href="/parts-list"
          data-testid="banner-parts-list-link"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground transition hover:bg-muted"
        >
          <ListChecks className="h-4 w-4" />
          My parts list
        </Link>
      </div>
      {showNotifyForm && (
        <div className="mt-4 border-t border-border/60 pt-4">
          <NotifyMeForm compact source={source} />
        </div>
      )}
    </div>
  );
}
