"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { getVisibleSidebarGroups, SIDEBAR_FOOTER_ITEMS, type NavItem } from "@/lib/nav";
import { ThemeSwitch } from "@/components/layout/theme-toggle";

function isItemActive(item: NavItem, pathname: string, domainParam: string | null): boolean {
  if (item.href === "/") return pathname === "/";
  if (item.domain) {
    return pathname.startsWith("/shop") && domainParam === item.domain;
  }
  if (item.href === "/shop") {
    return pathname.startsWith("/shop") && !domainParam;
  }
  if (item.href === "/ai") {
    return pathname.startsWith("/ai") || pathname.startsWith("/assistant");
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function Sidebar({
  open,
  onClose,
  availableDomains = [],
  menuToggleRef,
  onExpandLogo,
}: {
  open: boolean;
  onClose: () => void;
  availableDomains?: string[];
  menuToggleRef: React.RefObject<HTMLButtonElement | null>;
  onExpandLogo?: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const domainParam = searchParams.get("domain");
  const sidebarRef = useRef<HTMLElement>(null);
  const wasOpenRef = useRef(false);

  const groups = getVisibleSidebarGroups(availableDomains);

  // Close drawer on route change
  useEffect(() => {
    if (open) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, domainParam]);

  // Focus trap & Escape when mobile drawer is open; return focus to toggle on close
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      const focusFirst = () => {
        const firstLink = sidebarRef.current?.querySelector<HTMLElement>("a[href], button:not([disabled])");
        firstLink?.focus();
      };
      requestAnimationFrame(focusFirst);

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onClose();
          return;
        }
        if (e.key === "Tab" && sidebarRef.current) {
          const focusables = Array.from(
            sidebarRef.current.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          );
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };

      document.addEventListener("keydown", onKeyDown);
      return () => document.removeEventListener("keydown", onKeyDown);
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      menuToggleRef.current?.focus();
    }
  }, [open, onClose, menuToggleRef]);

  return (
    <>
      <aside
        ref={sidebarRef}
        className="iyu-sidebar"
        id="site-sidebar"
        aria-label="Site"
        data-open={open ? "true" : undefined}
      >
        <div className="iyu-sidebar__panel iyu-glass">
          <div className="iyu-brand" data-testid="brand">
            <button
              type="button"
              className="iyu-topnav-brand__logo-btn"
              onClick={onExpandLogo}
              aria-label="Expand InnovativeyoU logo"
            >
              <img
                className="iyu-brand__mark iyu-logo-light"
                src="/images/logo.light.svg"
                alt="InnovativeyoU"
                width={38}
                height={38}
              />
              <img
                className="iyu-brand__mark iyu-logo-dark"
                src="/images/logo.dark.svg"
                alt=""
                aria-hidden="true"
                width={38}
                height={38}
              />
            </button>
            <Link className="iyu-brand__text" href="/" aria-label="InnovativeyoU home" onClick={onClose}>
              <span className="iyu-brand__name">InnovativeyoU</span>
              <span className="iyu-brand__tag">Dream · Design · Build</span>
            </Link>
          </div>

          <nav className="iyu-side" aria-label="Main" data-testid="sidebar-nav">
            {groups.map((group) => (
              <div key={group.label}>
                <p className="iyu-side__label">{group.label}</p>
                <ul className="iyu-side__group">
                  {group.items.map((item) => {
                    const active = isItemActive(item, pathname, domainParam);
                    return (
                      <li key={item.testId}>
                        <Link
                          className={`iyu-side__link${item.aiAccent ? " iyu-side__link--ai" : ""}`}
                          href={item.href}
                          data-testid={item.testId}
                          aria-current={active ? "page" : undefined}
                          onClick={() => {
                            if (open) onClose();
                          }}
                        >
                          <svg aria-hidden="true">
                            <use href={item.icon} />
                          </svg>
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          <div className="iyu-side__foot">
            <div className="px-1 pb-2">
              <ThemeSwitch variant="labeled" />
            </div>
            <ul className="iyu-side__group">
              {SIDEBAR_FOOTER_ITEMS.map((item) => {
                const active = isItemActive(item, pathname, domainParam);
                return (
                  <li key={item.testId}>
                    <Link
                      className="iyu-side__link"
                      href={item.href}
                      data-testid={item.testId}
                      aria-current={active ? "page" : undefined}
                      onClick={() => {
                        if (open) onClose();
                      }}
                    >
                      <svg aria-hidden="true">
                        <use href={item.icon} />
                      </svg>
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </aside>

      <div
        className="iyu-scrim"
        hidden={!open}
        data-testid="sidebar-scrim"
        onClick={onClose}
      />
    </>
  );
}
