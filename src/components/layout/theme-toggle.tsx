"use client";

import { useEffect, useRef, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import {
  useColorScheme,
  type ColorSchemePreference,
} from "@/components/providers/theme-provider";
import { cn } from "@/lib/utils/cn";

const OPTIONS: {
  value: ColorSchemePreference;
  label: string;
  title: string;
  testId: string;
  Icon: typeof Sun;
}[] = [
  {
    value: "light",
    label: "Light",
    title: "Light colour theme",
    testId: "theme-light",
    Icon: Sun,
  },
  {
    value: "dark",
    label: "Dark",
    title: "Dark colour theme",
    testId: "theme-dark",
    Icon: Moon,
  },
  {
    value: "system",
    label: "System",
    title: "Follow system colour theme",
    testId: "theme-system",
    Icon: Monitor,
  },
];

export function ThemeSwitch({
  variant = "compact",
  className,
}: {
  variant?: "compact" | "labeled";
  className?: string;
}) {
  const { colorScheme, setColorScheme } = useColorScheme();
  const [mounted, setMounted] = useState(false);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeScheme: ColorSchemePreference = mounted ? colorScheme : "system";

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIdx = (idx + 1) % OPTIONS.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIdx = (idx - 1 + OPTIONS.length) % OPTIONS.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = OPTIONS.length - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      setColorScheme(OPTIONS[nextIdx].value);
      btnRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      data-testid="theme-switch"
      className={cn(
        "iyu-theme-switch",
        variant === "labeled" && "iyu-theme-switch--labeled",
        className
      )}
    >
      {OPTIONS.map(({ value, label, title, testId, Icon }, idx) => {
        const checked = activeScheme === value;
        return (
          <button
            key={value}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={label}
            title={title}
            tabIndex={checked ? 0 : -1}
            data-testid={testId}
            onClick={() => setColorScheme(value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className="iyu-theme-switch__btn"
          >
            <Icon aria-hidden="true" />
            {variant === "labeled" && <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function ThemeToggle() {
  return <ThemeSwitch variant="compact" />;
}
