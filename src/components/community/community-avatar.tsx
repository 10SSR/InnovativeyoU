"use client";

import { BadgeCheck, User } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export function CommunityAvatar({
  src,
  alt,
  size = "md",
  ring = false,
  ringSeen = false,
  verifiedBuyer = false,
  className,
}: {
  src?: string | null;
  alt: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  ring?: boolean;
  ringSeen?: boolean;
  verifiedBuyer?: boolean;
  className?: string;
}) {
  const dims = {
    xs: "h-7 w-7",
    sm: "h-9 w-9",
    md: "h-11 w-11",
    lg: "h-14 w-14",
    xl: "h-20 w-20",
  }[size];

  const iconDims = {
    xs: "h-3.5 w-3.5",
    sm: "h-4 w-4",
    md: "h-5 w-5",
    lg: "h-6 w-6",
    xl: "h-9 w-9",
  }[size];

  const avatarEl = (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-2 text-muted",
        dims,
        !ring && "border border-border",
        className
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <User className={iconDims} aria-hidden="true" />
      )}
    </div>
  );

  const wrapped = ring ? (
    <div
      className={cn(
        "inline-flex shrink-0 rounded-full iyu-comm-story-ring",
        ringSeen && "iyu-comm-story-ring--seen"
      )}
    >
      <div className="iyu-comm-story-inner">{avatarEl}</div>
    </div>
  ) : (
    avatarEl
  );

  if (!verifiedBuyer) return wrapped;

  return (
    <span className="relative inline-flex shrink-0">
      {wrapped}
      <span
        className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-surface text-accent"
        title="Verified Buyer"
        aria-label="Verified Buyer"
      >
        <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    </span>
  );
}
