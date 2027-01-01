"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  ArrowLeft,
  Bell,
  ChevronDown,
  Compass,
  Heart,
  HelpCircle,
  Home,
  Menu,
  PlaySquare,
  Plus,
  PlusSquare,
  Search,
  Send,
  Trophy,
  User,
  Users,
} from "lucide-react";
import { useCommunity } from "./community-context";
import { CommunityAvatar } from "./community-avatar";
import { ReportModal } from "./report-modal";
import { CreatePostModal } from "./create-post-modal";
import { AppSwitcherSheet } from "./app-switcher-sheet";

interface NavItem {
  label: string;
  href?: string;
  action?: "create";
  icon: React.ComponentType<{ className?: string }>;
  testId: string;
  badge?: number;
}

function getInnerPageTitle(pathname: string): string {
  if (pathname.startsWith("/community/qa")) return "Q&A";
  if (pathname.startsWith("/community/notifications")) return "Notifications";
  if (pathname.startsWith("/community/messages")) return "Messages";
  if (pathname.startsWith("/community/demos")) return "Demos";
  if (pathname.startsWith("/community/groups")) return "Groups";
  if (pathname.startsWith("/community/challenges")) return "Challenges";
  if (pathname.startsWith("/community/onboarding")) return "Edit profile";
  if (pathname.startsWith("/community/search")) return "Search";
  if (pathname.startsWith("/community/post/")) return "Post";
  return "Innovators";
}

export function CommunityShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    profile,
    unreadCount,
    messagesUnreadCount,
    createOpen,
    setCreateOpen,
    isSignedIn,
    triggerHomeRefresh,
    switcherOpen,
    setSwitcherOpen,
    hideMobileBar,
  } = useCommunity();

  const lastTabTapRef = useRef<{ tab: string; ts: number }>({ tab: "", ts: 0 });
  const logoBtnRef = useRef<HTMLButtonElement | null>(null);

  // Scope mobile immersive chrome hiding to active /community routes only.
  // Avoids CSS :has(.iyu-comm-shell) staying matched when Next.js caches hidden route trees.
  useEffect(() => {
    const inCommunity = pathname === "/community" || pathname.startsWith("/community/");
    if (inCommunity) {
      document.documentElement.setAttribute("data-in-community", "true");
    } else {
      document.documentElement.removeAttribute("data-in-community");
    }
    return () => {
      document.documentElement.removeAttribute("data-in-community");
    };
  }, [pathname]);

  const profileHref = profile?.username
    ? `/community/profile/${profile.username}`
    : isSignedIn
      ? "/community/onboarding"
      : "/sign-in?next=/community/onboarding";

  const sidebarItems: NavItem[] = [
    { label: "Home", href: "/community", icon: Home, testId: "community-nav-home" },
    { label: "Search", href: "/community/search", icon: Search, testId: "community-nav-search" },
    { label: "Explore", href: "/community/explore", icon: Compass, testId: "community-nav-explore" },
    { label: "Demos", href: "/community/demos", icon: PlaySquare, testId: "community-nav-demos" },
    { label: "Messages", href: "/community/messages", icon: Send, testId: "community-nav-messages" },
    {
      label: "Notifications",
      href: "/community/notifications",
      icon: Bell,
      testId: "community-nav-notifications",
      badge: unreadCount,
    },
    { label: "Create", action: "create", icon: PlusSquare, testId: "community-nav-create" },
    { label: "Q&A", href: "/community/qa", icon: HelpCircle, testId: "community-nav-qa" },
    { label: "Groups", href: "/community/groups", icon: Users, testId: "community-nav-groups" },
    { label: "Challenges", href: "/community/challenges", icon: Trophy, testId: "community-nav-challenges" },
    { label: "Profile", href: profileHref, icon: User, testId: "community-nav-profile" },
  ];

  const isActive = (href?: string) => {
    if (!href) return false;
    if (href === "/community") return pathname === "/community";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const isHome = pathname === "/community";
  const isExplore = pathname === "/community/explore" || pathname === "/community/search";
  const isMessages = pathname === "/community/messages";
  const isProfile = pathname.startsWith("/community/profile/");
  const isDemos = pathname === "/community/demos" || pathname.startsWith("/community/demos/");
  const isChatScreen =
    pathname.startsWith("/community/messages/") && pathname !== "/community/messages";
  const isBarHidden = createOpen || hideMobileBar || isChatScreen;

  const profileUsername = isProfile
    ? pathname.split("/community/profile/")[1]?.split("/")[0] || profile?.username || "Profile"
    : profile?.username || "Profile";

  const scrollToTop = () => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleMobileTabTap = (tab: string, active: boolean, e?: React.MouseEvent) => {
    const now = Date.now();
    const isDoubleTap =
      lastTabTapRef.current.tab === tab && now - lastTabTapRef.current.ts < 350;
    lastTabTapRef.current = { tab, ts: now };

    if (active && tab === "home") {
      e?.preventDefault();
      scrollToTop();
      triggerHomeRefresh();
      return;
    }

    if (active && isDoubleTap) {
      e?.preventDefault();
      scrollToTop();
    }
  };

  return (
    <div className="iyu-comm-shell flex w-full">
      {/* Desktop / Tablet left sidebar (>= 768px) — UNCHANGED */}
      <aside
        className="iyu-comm-sidebar sticky top-0 hidden h-[calc(100vh-64px)] shrink-0 flex-col justify-between px-3 py-5 md:flex md:w-[76px] lg:w-[244px]"
        aria-label="Community navigation"
      >
        <div className="space-y-1">
          <Link
            href="/community"
            className="mb-4 flex min-h-[44px] items-center gap-3 rounded-xl px-2.5"
            data-testid="community-brand-link"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo.light.svg"
              alt="InnovativeyoU"
              width={28}
              height={28}
              className="iyu-logo-light h-7 w-7 shrink-0 object-contain"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo.dark.svg"
              alt=""
              aria-hidden="true"
              width={28}
              height={28}
              className="iyu-logo-dark h-7 w-7 shrink-0 object-contain"
            />
            <span className="hidden font-heading text-base font-bold tracking-tight lg:inline">
              Innovators
            </span>
          </Link>

          <nav className="space-y-1">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              if (item.action === "create") {
                return (
                  <button
                    key={item.testId}
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="iyu-comm-nav-item flex w-full items-center justify-center gap-3 px-3 text-left text-sm lg:justify-start"
                    data-testid={item.testId}
                    aria-label="Create post"
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="hidden lg:inline">{item.label}</span>
                  </button>
                );
              }
              return (
                <Link
                  key={item.testId}
                  href={item.href!}
                  data-active={isActive(item.href)}
                  className="iyu-comm-nav-item relative flex items-center justify-center gap-3 px-3 text-sm lg:justify-start"
                  data-testid={item.testId}
                  aria-label={item.label}
                >
                  <span className="relative flex shrink-0">
                    {item.testId === "community-nav-profile" && profile ? (
                      <CommunityAvatar
                        src={profile.photoURL}
                        alt={profile.displayName}
                        size="xs"
                      />
                    ) : (
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    )}
                    {item.badge && item.badge > 0 ? (
                      <span
                        className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white"
                        data-testid="community-nav-unread-badge"
                      >
                        {item.badge > 99 ? "99+" : item.badge}
                      </span>
                    ) : null}
                  </span>
                  <span className="hidden lg:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <Link
          href="/community/onboarding"
          className="iyu-comm-nav-item flex items-center justify-center gap-3 px-3 text-sm lg:justify-start"
          data-testid="community-nav-more"
          aria-label="More and settings"
        >
          <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="hidden lg:inline">More</span>
        </Link>
      </aside>

      {/* Main area */}
      <div
        className="iyu-comm-main-pad flex min-w-0 flex-1 flex-col md:pb-8"
        data-bar-hidden={isBarHidden ? "true" : "false"}
      >
        {/* Mobile sticky top bar (< 768px) — exact reference layout: [ + ]   Innovators v   [ Heart ] */}
        {isHome ? (
          <header
            className="iyu-comm-m-topbar sticky top-0 z-30 flex items-center justify-between px-2 md:hidden"
            data-testid="community-m-topbar-home"
          >
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex h-11 w-11 items-center justify-center rounded-full text-text"
              aria-label="Create post"
              data-testid="community-m-tab-create"
            >
              <Plus className="h-[26px] w-[26px]" strokeWidth={1.9} aria-hidden="true" />
            </button>

            <button
              ref={logoBtnRef}
              type="button"
              onClick={() => setSwitcherOpen(!switcherOpen)}
              className="flex h-11 items-center gap-1.5 rounded-full px-3 text-text"
              aria-label="Open InnovativeyoU app switcher"
              aria-expanded={switcherOpen}
              data-testid="community-m-logo-switcher"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo.light.svg"
                alt=""
                aria-hidden="true"
                width={22}
                height={22}
                className="iyu-logo-light h-[22px] w-[22px] shrink-0 object-contain"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo.dark.svg"
                alt=""
                aria-hidden="true"
                width={22}
                height={22}
                className="iyu-logo-dark h-[22px] w-[22px] shrink-0 object-contain"
              />
              <span className="font-heading text-[20px] font-bold tracking-tight">Innovators</span>
              <ChevronDown className="h-4 w-4 opacity-70" aria-hidden="true" />
            </button>

            <Link
              href="/community/notifications"
              className="relative flex h-11 w-11 items-center justify-center rounded-full text-text"
              aria-label="Notifications"
              data-testid="community-m-notifications"
            >
              <Heart className="h-[24px] w-[24px]" strokeWidth={1.9} aria-hidden="true" />
              {unreadCount > 0 && (
                <span
                  className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-danger"
                  data-testid="community-m-notifications-dot"
                />
              )}
            </Link>
          </header>
        ) : isExplore ? (
          <header
            className="iyu-comm-m-topbar sticky top-0 z-30 flex items-center gap-2 px-3 md:hidden"
            data-testid="community-m-topbar-explore"
          >
            <button
              type="button"
              onClick={() => router.push("/community/search")}
              className="flex h-9 w-full items-center gap-2 rounded-xl border border-border bg-surface-2 px-3 text-left text-sm text-muted"
              aria-label="Search innovators, tags, groups"
              data-testid="community-m-explore-search"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Search innovators, tags, groups</span>
            </button>
          </header>
        ) : isProfile ? (
          <header
            className="iyu-comm-m-topbar sticky top-0 z-30 flex items-center justify-between px-3 md:hidden"
            data-testid="community-m-topbar-profile"
          >
            <span className="truncate font-heading text-base font-bold text-text">
              {profileUsername}
            </span>
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="flex h-11 w-11 items-center justify-center rounded-full text-text"
                aria-label="Create post"
                data-testid="community-m-profile-create"
              >
                <PlusSquare className="h-[22px] w-[22px]" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => router.push("/community/onboarding")}
                className="flex h-11 w-11 items-center justify-center rounded-full text-text"
                aria-label="Profile menu"
                data-testid="community-m-profile-menu"
              >
                <Menu className="h-[22px] w-[22px]" aria-hidden="true" />
              </button>
            </div>
          </header>
        ) : (
          <header
            className="iyu-comm-m-topbar sticky top-0 z-30 flex items-center gap-2 px-1.5 md:hidden"
            data-testid="community-m-topbar-inner"
          >
            <button
              type="button"
              onClick={() => router.back()}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text"
              aria-label="Go back"
              data-testid="community-m-back"
            >
              <ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" />
            </button>
            <span
              className="truncate font-heading text-base font-bold text-text"
              data-testid="community-m-title"
            >
              {getInnerPageTitle(pathname)}
            </span>
          </header>
        )}

        <div className="mx-auto w-full max-w-[1040px] flex-1 px-3 py-4 sm:px-6 sm:py-6">
          {children}
        </div>
      </div>

      {/* Floating frosted glass bottom pill bar (< 768px) — exact reference order:
          Home | Demos | Messages | Explore | Profile */}
      {!isBarHidden && (
        <nav
          className="iyu-comm-m-tabbar fixed z-40 flex items-center justify-between gap-1 md:hidden"
          aria-label="Community tabs"
          data-testid="community-m-tabbar"
        >
          <Link
            href="/community"
            className="iyu-comm-m-tab"
            aria-label="Home"
            aria-current={isHome ? "page" : undefined}
            data-active={isHome ? "true" : "false"}
            data-testid="community-m-tab-home"
            onClick={(e) => handleMobileTabTap("home", isHome, e)}
          >
            <Home
              className="h-[24px] w-[24px]"
              strokeWidth={isHome ? 2.2 : 1.9}
              fill={isHome ? "currentColor" : "none"}
              aria-hidden="true"
            />
          </Link>

          <Link
            href="/community/demos"
            className="iyu-comm-m-tab"
            aria-label="Demos"
            aria-current={isDemos ? "page" : undefined}
            data-active={isDemos ? "true" : "false"}
            data-testid="community-m-tab-demos"
            onClick={(e) => handleMobileTabTap("demos", isDemos, e)}
          >
            <PlaySquare
              className="h-[24px] w-[24px]"
              strokeWidth={isDemos ? 2.2 : 1.9}
              fill={isDemos ? "currentColor" : "none"}
              aria-hidden="true"
            />
          </Link>

          <Link
            href="/community/messages"
            className="iyu-comm-m-tab relative"
            aria-label="Messages"
            aria-current={isMessages ? "page" : undefined}
            data-active={isMessages ? "true" : "false"}
            data-testid="community-m-messages"
            onClick={(e) => handleMobileTabTap("messages", isMessages, e)}
          >
            <Send
              className="h-[23px] w-[23px]"
              strokeWidth={isMessages ? 2.2 : 1.9}
              fill={isMessages ? "currentColor" : "none"}
              aria-hidden="true"
            />
            {messagesUnreadCount > 0 && (
              <span
                className="absolute right-2.5 top-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white"
                data-testid="community-m-messages-badge"
              >
                {messagesUnreadCount > 99 ? "99+" : messagesUnreadCount}
              </span>
            )}
          </Link>

          <Link
            href="/community/explore"
            className="iyu-comm-m-tab"
            aria-label="Explore"
            aria-current={isExplore ? "page" : undefined}
            data-active={isExplore ? "true" : "false"}
            data-testid="community-m-tab-explore"
            onClick={(e) => handleMobileTabTap("explore", isExplore, e)}
          >
            <Search
              className="h-[24px] w-[24px]"
              strokeWidth={isExplore ? 2.6 : 1.9}
              aria-hidden="true"
            />
          </Link>

          <Link
            href={profileHref}
            className="iyu-comm-m-tab relative"
            aria-label="Profile"
            aria-current={isProfile ? "page" : undefined}
            data-active={isProfile ? "true" : "false"}
            data-testid="community-m-tab-profile"
            onClick={(e) => handleMobileTabTap("profile", isProfile, e)}
          >
            {profile ? (
              <span className={isProfile ? "iyu-comm-m-avatar-ring" : "inline-flex"}>
                <CommunityAvatar
                  src={profile.photoURL}
                  alt={profile.displayName}
                  size="xs"
                />
              </span>
            ) : (
              <User
                className="h-[24px] w-[24px]"
                strokeWidth={isProfile ? 2.2 : 1.9}
                fill={isProfile ? "currentColor" : "none"}
                aria-hidden="true"
              />
            )}
            {unreadCount > 0 && (
              <span className="absolute bottom-2.5 right-3.5 h-2 w-2 rounded-full bg-danger ring-2 ring-surface" />
            )}
          </Link>
        </nav>
      )}

      <AppSwitcherSheet returnFocusRef={logoBtnRef} />
      <CreatePostModal />
      <ReportModal />
    </div>
  );
}
