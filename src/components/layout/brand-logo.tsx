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
        src="/images/logo.light.svg"
        alt="InnovativeyoU"
        width={48}
        height={32}
        className="iyu-logo-light h-8 w-12 shrink-0 rounded-lg object-contain"
      />
      <img
        src="/images/logo.dark.svg"
        alt=""
        aria-hidden="true"
        width={48}
        height={32}
        className="iyu-logo-dark h-8 w-12 shrink-0 rounded-lg object-contain"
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
