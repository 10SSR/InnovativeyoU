"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Cpu,
  FolderKanban,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useCartStore } from "@/stores/cart-store";
import { useCommunity } from "./community-context";

interface SwitcherRow {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  testId: string;
  current?: boolean;
  badge?: number;
}

export function AppSwitcherSheet({
  returnFocusRef,
}: {
  returnFocusRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const { switcherOpen, setSwitcherOpen } = useCommunity();
  const cartItems = useCartStore((s) => s.items);
  const cartCount = cartItems.reduce((sum, item) => sum + (item.quantity || 0), 0);

  const sheetRef = useRef<HTMLDivElement>(null);
  const dragStartYRef = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const closeSheet = () => {
    setDragOffsetY(0);
    setSwitcherOpen(false);
    // Return focus to the logo button that opened the sheet
    window.setTimeout(() => {
      returnFocusRef.current?.focus();
    }, 0);
  };

  // Focus trap + Escape key handling
  useEffect(() => {
    if (!switcherOpen) return;
    const sheet = sheetRef.current;
    if (!sheet) return;

    const getFocusable = () =>
      Array.from(
        sheet.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);

    // Move focus into the sheet on open
    const focusables = getFocusable();
    focusables[0]?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setDragOffsetY(0);
        setSwitcherOpen(false);
        window.setTimeout(() => {
          returnFocusRef.current?.focus();
        }, 0);
        return;
      }

      if (e.key === "Tab") {
        const els = getFocusable();
        if (els.length === 0) return;
        const first = els[0]!;
        const last = els[els.length - 1]!;
        if (e.shiftKey) {
          if (document.activeElement === first || !sheet.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last || !sheet.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [switcherOpen, setSwitcherOpen, returnFocusRef]);

  if (!switcherOpen) return null;

  const rows: SwitcherRow[] = [
    {
      label: "Community",
      href: "/community",
      icon: Users,
      testId: "community-m-switcher-community",
      current: true,
    },
    {
      label: "Shop",
      href: "/shop",
      icon: ShoppingBag,
      testId: "community-m-switcher-shop",
    },
    {
      label: "Projects",
      href: "/kits",
      icon: FolderKanban,
      testId: "community-m-switcher-projects",
    },
    {
      label: "Learn",
      href: "/blog",
      icon: BookOpen,
      testId: "community-m-switcher-learn",
    },
    {
      label: "AI Lab",
      href: "/ai",
      icon: Sparkles,
      testId: "community-m-switcher-ai",
    },
    {
      label: "Workspace",
      href: "/workspace",
      icon: Cpu,
      testId: "community-m-switcher-workspace",
    },
    {
      label: "Cart",
      href: "/cart",
      icon: ShoppingCart,
      testId: "community-m-switcher-cart",
      badge: cartCount > 0 ? cartCount : undefined,
    },
  ];

  const handleTouchStart = (e: React.TouchEvent) => {
    dragStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragStartYRef.current === null) return;
    const currentY = e.touches[0]?.clientY ?? dragStartYRef.current;
    const delta = currentY - dragStartYRef.current;
    if (delta > 0) {
      setDragOffsetY(delta);
    }
  };

  const handleTouchEnd = () => {
    if (dragOffsetY > 70) {
      closeSheet();
    } else {
      setDragOffsetY(0);
    }
    dragStartYRef.current = null;
  };

  const handlePointerDownDrag = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    dragStartYRef.current = e.clientY;
  };

  const handlePointerMoveDrag = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" || dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    if (delta > 0) {
      setDragOffsetY(delta);
    }
  };

  const handlePointerUpDrag = () => {
    if (dragOffsetY > 70) {
      closeSheet();
    } else {
      setDragOffsetY(0);
    }
    dragStartYRef.current = null;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:hidden"
      data-testid="community-m-switcher-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeSheet();
        }
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="community-m-switcher-title"
        data-testid="community-m-switcher-sheet"
        className="iyu-comm-sheet-in flex max-h-[88dvh] w-full flex-col rounded-t-3xl border-t border-border bg-surface text-text shadow-2xl"
        style={{
          backgroundColor: "var(--surface)",
          paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))",
          transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
        }}
      >
        {/* Drag handle + header */}
        <div
          className="touch-none select-none px-4 pb-2 pt-3"
          data-testid="community-m-switcher-handle"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onPointerDown={handlePointerDownDrag}
          onPointerMove={handlePointerMoveDrag}
          onPointerUp={handlePointerUpDrag}
        >
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo.light.svg"
                alt=""
                aria-hidden="true"
                width={26}
                height={26}
                className="iyu-logo-light h-[26px] w-[26px] shrink-0 object-contain"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo.dark.svg"
                alt=""
                aria-hidden="true"
                width={26}
                height={26}
                className="iyu-logo-dark h-[26px] w-[26px] shrink-0 object-contain"
              />
              <h2
                id="community-m-switcher-title"
                className="font-heading text-lg font-bold tracking-tight text-text"
              >
                InnovativeyoU
              </h2>
            </div>
            <button
              type="button"
              onClick={closeSheet}
              className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-text"
              aria-label="Close app switcher"
              data-testid="community-m-switcher-close"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Navigation rows */}
        <nav className="flex-1 overflow-y-auto px-3 py-1" aria-label="InnovativeyoU apps">
          <ul className="space-y-1">
            {rows.map((row) => {
              const Icon = row.icon;
              return (
                <li key={row.testId}>
                  <Link
                    href={row.href}
                    onClick={() => {
                      setDragOffsetY(0);
                      setSwitcherOpen(false);
                    }}
                    className={`flex min-h-[52px] items-center gap-3.5 rounded-2xl px-3.5 text-[15px] font-medium transition-colors ${
                      row.current
                        ? "bg-surface-2 text-text"
                        : "text-text hover:bg-surface-2/70"
                    }`}
                    aria-current={row.current ? "page" : undefined}
                    data-testid={row.testId}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        row.current
                          ? "bg-primary text-primary-fg"
                          : "bg-surface-2 text-text"
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="flex-1">{row.label}</span>
                    {row.current && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-primary"
                        data-testid="community-m-switcher-current-badge"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Current
                      </span>
                    )}
                    {typeof row.badge === "number" && row.badge > 0 && (
                      <span
                        className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-fg"
                        data-testid="community-m-switcher-cart-count"
                      >
                        {row.badge > 99 ? "99+" : row.badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Footer exit row */}
        <div className="mt-1 border-t border-border px-3 pt-2">
          <Link
            href="/"
            onClick={() => {
              setDragOffsetY(0);
              setSwitcherOpen(false);
            }}
            className="flex min-h-[52px] items-center gap-3 rounded-2xl px-3.5 text-[15px] font-semibold text-primary hover:bg-surface-2"
            data-testid="community-m-switcher-home"
          >
            <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Back to InnovativeyoU home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
