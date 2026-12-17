"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Search,
  ShoppingCart,
  Sparkles,
  Menu,
  X,
  Heart,
  ChevronDown,
  Home,
  Cpu,
  FolderKanban,
  HelpCircle,
  Mail,
  Layers,
  User,
} from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { BrandLogo } from "./brand-logo";
import { ThemeToggle } from "./theme-toggle";
import { Button } from "@/components/ui/button";
import { LiveSearchInput } from "@/components/shop/live-search-input";
import { useCartStore } from "@/stores/cart-store";
import { cn } from "@/lib/utils/cn";

const productDropdownLinks = [
  { href: "/categories", label: "All Categories" },
  { href: "/categories/microcontrollers", label: "Microcontrollers & Dev Boards" },
  { href: "/categories/sensors", label: "Sensors & Modules" },
  { href: "/categories/motors-drivers", label: "Motors & Drivers" },
  { href: "/categories/drone-parts", label: "Drones & Accessories" },
  { href: "/categories/batteries-power", label: "Power & Batteries" },
];

const resourceDropdownLinks = [
  { href: "/compatibility", label: "Compatibility Checker", Icon: Cpu },
  { href: "/workspace", label: "Project Workspace", Icon: FolderKanban },
  { href: "/faq", label: "FAQ", Icon: HelpCircle },
  { href: "/contact", label: "Contact Support", Icon: Mail },
];

export function Header() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<"products" | "resources" | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const items = useCartStore((s) => s.items);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  const totalCount = items.reduce((sum, i) => sum + i.quantity, 0);

  useEffect(() => {
    try {
      const auth = getFirebaseAuth();
      return onAuthStateChanged(auth, (user) => {
        setSignedIn(Boolean(user));
      });
    } catch {
      return undefined;
    }
  }, []);

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header
      className="sticky top-0 z-40 px-3 pt-2.5 sm:px-6"
      onMouseLeave={() => setOpenMenu(null)}
    >
      <div className="iyu-glass-nav mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 rounded-full px-4 sm:px-5">
        <div className="flex items-center gap-4">
          <BrandLogo showTagline />

          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary">
            <Link
              href="/"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all",
                isActive("/")
                  ? "bg-slate-900 text-white shadow-sm dark:bg-primary dark:text-primary-fg"
                  : "text-muted hover:bg-surface/80 hover:text-text"
              )}
            >
              <Home className="h-3.5 w-3.5" />
              Home
            </Link>

            {/* Products dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu("products")}
            >
              <Link
                href="/categories"
                onClick={() => setOpenMenu(null)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all",
                  isActive("/categories") || isActive("/products")
                    ? "bg-slate-900 text-white shadow-sm dark:bg-primary dark:text-primary-fg"
                    : "text-muted hover:bg-surface/80 hover:text-text"
                )}
              >
                Products
                <ChevronDown className="h-3.5 w-3.5 opacity-70" />
              </Link>
              {openMenu === "products" && (
                <div className="absolute left-0 top-full pt-2 w-64 z-50">
                  <div className="iyu-glass rounded-2xl p-2 space-y-0.5">
                    {productDropdownLinks.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpenMenu(null)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-text hover:bg-surface-2 transition-colors"
                      >
                        <Layers className="h-3.5 w-3.5 text-primary shrink-0" />
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <Link
              href="/kits"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all",
                isActive("/kits")
                  ? "bg-slate-900 text-white shadow-sm dark:bg-primary dark:text-primary-fg"
                  : "text-muted hover:bg-surface/80 hover:text-text"
              )}
            >
              Project Kits
            </Link>

            <Link
              href="/assistant"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all",
                isActive("/assistant")
                  ? "bg-slate-900 text-white shadow-sm dark:bg-ai dark:text-ai-fg"
                  : "text-text hover:bg-surface/80"
              )}
            >
              AI Assistant
              <Sparkles className="h-3.5 w-3.5 text-primary" />
            </Link>

            {/* Resources dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu("resources")}
            >
              <button
                type="button"
                onClick={() =>
                  setOpenMenu((prev) => (prev === "resources" ? null : "resources"))
                }
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all",
                  isActive("/compatibility") || isActive("/workspace") || isActive("/faq") || isActive("/contact")
                    ? "bg-slate-900 text-white shadow-sm dark:bg-primary dark:text-primary-fg"
                    : "text-muted hover:bg-surface/80 hover:text-text"
                )}
              >
                Resources
                <ChevronDown className="h-3.5 w-3.5 opacity-70" />
              </button>
              {openMenu === "resources" && (
                <div className="absolute left-0 top-full pt-2 w-60 z-50">
                  <div className="iyu-glass rounded-2xl p-2 space-y-0.5">
                    {resourceDropdownLinks.map(({ href, label, Icon }) => (
                      <Link
                        key={href}
                        href={href}
                        onClick={() => setOpenMenu(null)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-text hover:bg-surface-2 transition-colors"
                      >
                        <Icon className="h-3.5 w-3.5 text-primary shrink-0" />
                        {label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <Link
              href="/about"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all",
                isActive("/about")
                  ? "bg-slate-900 text-white shadow-sm dark:bg-primary dark:text-primary-fg"
                  : "text-muted hover:bg-surface/80 hover:text-text"
              )}
            >
              About
            </Link>
          </nav>
        </div>

        <div className="hidden md:flex flex-1 max-w-xs lg:max-w-sm items-center">
          <LiveSearchInput variant="header" />
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileSearchOpen(true)}
            aria-label="Open search"
          >
            <Search className="h-4 w-4" />
          </Button>

          <ThemeToggle />

          <Link
            href="/wishlist"
            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-surface/80 hover:text-text transition-colors"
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
            className="relative rounded-full"
          >
            <ShoppingCart className="h-4 w-4" />
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-slate-900 px-1 text-[10px] font-bold text-white dark:bg-primary dark:text-primary-fg">
              {totalCount}
            </span>
          </Button>

          <Link
            href={signedIn ? "/account" : "/sign-in"}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 transition-colors dark:bg-primary dark:text-primary-fg"
          >
            {signedIn ? (
              <>
                <User className="h-3.5 w-3.5" />
                Account
              </>
            ) : (
              "Sign In"
            )}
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
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            <Link href="/" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium text-text hover:bg-surface-2">Home</Link>
            <Link href="/categories" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium text-text hover:bg-surface-2">Products</Link>
            <Link href="/kits" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium text-text hover:bg-surface-2">Project Kits</Link>
            <Link href="/assistant" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium text-primary bg-primary/10">AI Assistant</Link>
            <Link href="/compatibility" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium text-text hover:bg-surface-2">Compatibility Checker</Link>
            <Link href="/workspace" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium text-text hover:bg-surface-2">Project Workspace</Link>
            <Link href="/about" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium text-text hover:bg-surface-2">About</Link>
            <Link href="/wishlist" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium text-text hover:bg-surface-2">Wishlist</Link>
            <Link href={signedIn ? "/account" : "/sign-in"} onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-semibold text-primary hover:bg-surface-2">
              {signedIn ? "Account" : "Sign In"}
            </Link>
          </nav>
        </div>
      )}

      {mobileSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-bg/95 backdrop-blur-md p-4 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile search"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="font-heading text-sm font-semibold text-text">
              Search InnovativeyoU
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMobileSearchOpen(false)}
              aria-label="Close search"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
          <LiveSearchInput
            variant="mobile-overlay"
            autoFocus
            onMobileClose={() => setMobileSearchOpen(false)}
          />
        </div>
      )}
    </header>
  );
}
