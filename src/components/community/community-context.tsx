"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import type { InnovatorProfile } from "@/types/community";

export interface ReportTarget {
  targetPath: string;
  targetType: "post" | "comment" | "profile" | "question" | "answer" | "message" | "story";
  label?: string;
}

interface CommunityContextValue {
  authReady: boolean;
  isSignedIn: boolean;
  firebaseUid: string | null;
  profile: InnovatorProfile | null;
  profileLoading: boolean;
  unreadCount: number;
  refreshProfile: () => Promise<void>;
  refreshUnread: () => Promise<void>;
  setUnreadCount: (count: number) => void;
  createOpen: boolean;
  setCreateOpen: (open: boolean) => void;
  reportTarget: ReportTarget | null;
  openReport: (target: ReportTarget) => void;
  closeReport: () => void;
  lastCreatedPostId: string | null;
  notifyPostCreated: (postId: string) => void;
  refreshTrigger: number;
  triggerHomeRefresh: () => void;
  switcherOpen: boolean;
  setSwitcherOpen: (open: boolean) => void;
  hideMobileBar: boolean;
  setHideMobileBar: (hide: boolean) => void;
  messagesUnreadCount: number;
  setMessagesUnreadCount: (count: number) => void;
}

const CommunityContext = createContext<CommunityContextValue | null>(null);

export function CommunityProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [profile, setProfile] = useState<InnovatorProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [lastCreatedPostId, setLastCreatedPostId] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [hideMobileBar, setHideMobileBar] = useState(false);
  const [messagesUnreadCount, setMessagesUnreadCount] = useState(0);

  const refreshProfile = useCallback(async () => {
    setProfileLoading(true);
    try {
      const res = await fetch("/api/community/me", { cache: "no-store" });
      if (!res.ok) {
        setProfile(null);
        return;
      }
      const data = await res.json();
      setProfile(data.profile ?? null);
    } catch {
      setProfile(null);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const refreshUnread = useCallback(async () => {
    try {
      const res = await fetch("/api/community/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUnreadCount(Number(data.unreadCount ?? 0));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    try {
      const auth = getFirebaseAuth();
      const unsub = onAuthStateChanged(auth, (user) => {
        if (!mounted) return;
        setFirebaseUid(user?.uid ?? null);
        setAuthReady(true);
        if (user) {
          void refreshProfile();
          void refreshUnread();
        } else {
          setProfile(null);
          setUnreadCount(0);
          setProfileLoading(false);
        }
      });
      return () => {
        mounted = false;
        unsub();
      };
    } catch {
      const t = window.setTimeout(() => {
        if (!mounted) return;
        setAuthReady(true);
        setProfileLoading(false);
      }, 0);
      return () => {
        mounted = false;
        window.clearTimeout(t);
      };
    }
  }, [refreshProfile, refreshUnread]);

  const openReport = useCallback((target: ReportTarget) => setReportTarget(target), []);
  const closeReport = useCallback(() => setReportTarget(null), []);
  const notifyPostCreated = useCallback((postId: string) => {
    setLastCreatedPostId(postId);
  }, []);
  const triggerHomeRefresh = useCallback(() => {
    setRefreshTrigger((n) => n + 1);
  }, []);

  return (
    <CommunityContext.Provider
      value={{
        authReady,
        isSignedIn: Boolean(firebaseUid),
        firebaseUid,
        profile,
        profileLoading,
        unreadCount,
        refreshProfile,
        refreshUnread,
        setUnreadCount,
        createOpen,
        setCreateOpen,
        reportTarget,
        openReport,
        closeReport,
        lastCreatedPostId,
        notifyPostCreated,
        refreshTrigger,
        triggerHomeRefresh,
        switcherOpen,
        setSwitcherOpen,
        hideMobileBar,
        setHideMobileBar,
        messagesUnreadCount,
        setMessagesUnreadCount,
      }}
    >
      {children}
    </CommunityContext.Provider>
  );
}

export function useCommunity() {
  const ctx = useContext(CommunityContext);
  if (!ctx) {
    throw new Error("useCommunity must be used within CommunityProvider");
  }
  return ctx;
}
