import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export function BrandLogo({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const sizes = {
    sm: "text-lg",
    md: "text-xl",
    lg: "text-2xl",
  };

  return (
    <Link
      href="/"
      className={cn(
        "inline-flex items-center gap-2 font-heading font-bold tracking-tight text-text hover:opacity-90 transition-opacity",
        sizes[size],
        className
      )}
      aria-label="InnovativeyoU Home"
    >
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-primary/40 bg-primary/10 text-primary">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="7" y="7" width="10" height="10" rx="2" />
          <path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l2.5 2.5M16.5 16.5L19 19M19 5l-2.5 2.5M7.5 16.5L5 19" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        </svg>
      </span>
      <span>
        Innovativeyo<span className="text-accent">U</span>
      </span>
    </Link>
  );
}
