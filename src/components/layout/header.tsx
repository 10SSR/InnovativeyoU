"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Search,
  ShoppingCart,
  Sparkles,
  Cpu,
  FolderKanban,
  User,
  Menu,
  X,
  Heart,
} from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { ThemeToggle } from "./theme-toggle";
import { Button } from "@/components/ui/button";
import { useCartStore } from "@/stores/cart-store";
import { cn } from "@/lib/utils/cn";

const navLinks = [
  { href: "/categories", label: "Store" },
  { href: "/kits", label: "Kits" },
  { href: "/compatibility", label: "Compatibility", icon: Cpu },
  { href: "/workspace", label: "Workspace", icon: FolderKanban },
  { href: "/assistant", label: "Ask AI", icon: Sparkles, ai: true },
];

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const items = useCartStore((s) => s.items);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  const totalCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <BrandLogo />
          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary">
            {navLinks.map((link) => {
              const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                    link.ai
                      ? "text-ai hover:bg-ai/10"
                      : active
                        ? "bg-surface-2 text-primary"
                        : "text-muted hover:bg-surface-2 hover:text-text"
                  )}
                >
                  {Icon && <Icon className="h-4 w-4" />}
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <form
          onSubmit={handleSearch}
          className="hidden md:flex flex-1 max-w-md items-center relative"
          role="search"
        >
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ESP32, sensors, motors, or ask what to build..."
            aria-label="Search components and kits"
            className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-4 text-sm text-text placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </form>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />

          <Link
            href="/wishlist"
            className="hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-text transition-colors"
            aria-label="Wishlist"
            title="Wishlist"
          >
            <Heart className="h-4 w-4" />
          </Link>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setDrawerOpen(true)}
            aria-label={`Shopping cart with ${totalCount} items`}
            className="relative"
          >
            <ShoppingCart className="h-4 w-4" />
            {totalCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-fg">
                {totalCount}
              </span>
            )}
          </Button>

          <Link
            href="/account"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-text transition-colors"
            aria-label="Account"
            title="Account"
          >
            <User className="h-4 w-4" />
          </Link>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-border bg-surface px-4 py-4 lg:hidden">
          <form onSubmit={handleSearch} className="mb-3 flex items-center relative" role="search">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search components, kits, or project ideas..."
              aria-label="Search components"
              className="h-10 w-full rounded-xl border border-border bg-bg pl-9 pr-4 text-sm text-text placeholder:text-muted"
            />
          </form>
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "rounded-xl px-3 py-2.5 text-sm font-medium",
                  link.ai ? "text-ai bg-ai/10" : "text-text hover:bg-surface-2"
                )}
              >
                {link.label}
              </Link>
            ))}
            <Link
              href="/wishlist"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 text-sm font-medium text-text hover:bg-surface-2"
            >
              Wishlist
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
