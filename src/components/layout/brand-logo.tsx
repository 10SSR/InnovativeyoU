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
      <img
        src="/images/brand-mark.png"
        alt=""
        width={36}
        height={36}
        className="h-9 w-9 shrink-0 rounded-xl bg-white object-contain p-0.5 shadow-sm ring-1 ring-black/5"
      />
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
