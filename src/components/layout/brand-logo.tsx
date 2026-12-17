import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export function BrandLogo({
  className,
  size = "md",
  showTagline = false,
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
}) {
  const sizes = {
    sm: "text-base",
    md: "text-lg",
    lg: "text-2xl",
  };

  return (
    <Link
      href="/"
      className={cn(
        "inline-flex items-center gap-2.5 font-heading font-bold tracking-tight text-text hover:opacity-90 transition-opacity",
        sizes[size],
        className
      )}
      aria-label="InnovativeyoU Home"
    >
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-indigo-950 text-white shadow-sm">
        <span className="font-heading text-sm font-extrabold tracking-tighter">
          <span className="text-indigo-300">I</span>U
        </span>
      </span>
      <span className="flex flex-col leading-none">
        <span>
          Innovativeyo<span className="text-primary">U</span>
        </span>
        {showTagline && (
          <span className="mt-0.5 text-[10px] font-medium tracking-wide text-muted">
            Dream &bull; Design &bull; Build
          </span>
        )}
      </span>
    </Link>
  );
}
