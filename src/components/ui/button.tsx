import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-fg hover:brightness-110 dark:bg-[#e5a928] dark:bg-[linear-gradient(135deg,#fff0a8_0%,#f5c451_28%,#e5a928_62%,#b8760b_100%)] dark:border dark:border-[#ffd978] dark:text-[#0a0a0a] dark:hover:brightness-105 shadow-sm dark:shadow-[inset_0_1px_0_rgba(255,250,220,0.55)] glow-primary font-semibold",
        secondary:
          "bg-surface-2 text-text border border-border hover:bg-border/60 dark:bg-transparent dark:border-[#333333] dark:hover:bg-surface-2",
        outline:
          "border border-border bg-transparent text-text hover:bg-surface-2",
        ghost: "text-text hover:bg-surface-2",
        ai: "bg-ai text-ai-fg hover:brightness-110 shadow-sm glow-ai dark:bg-[#e5a928] dark:bg-[linear-gradient(135deg,#fff0a8_0%,#f5c451_28%,#e5a928_62%,#b8760b_100%)] dark:border dark:border-[#ffd978] dark:text-[#0a0a0a] dark:hover:brightness-105 dark:shadow-[inset_0_1px_0_rgba(255,250,220,0.55)] font-semibold",
        accent: "bg-accent text-accent-fg hover:brightness-110 font-semibold",
        danger: "bg-danger text-white hover:brightness-110 font-semibold",
      },
      size: {
        sm: "h-8 px-3 text-xs rounded-lg",
        md: "h-10 px-4 py-2",
        lg: "h-12 px-6 text-base rounded-2xl",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { buttonVariants };
