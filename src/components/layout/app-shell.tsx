"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Sidebar } from "./sidebar";
import { TopBar } from "./topbar";
import { LogoLightbox } from "./logo-lightbox";

export function AppShell({
  children,
  footer,
  availableDomains = [],
}: {
  children: React.ReactNode;
  footer: React.ReactNode;
  availableDomains?: string[];
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [logoOpen, setLogoOpen] = useState(false);
  const [deviceVariant, setDeviceVariant] = useState<"desktop" | "mobile">("desktop");
  const menuToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 768px)");
    const update = () => {
      const next = mq.matches ? "mobile" : "desktop";
      setDeviceVariant(next);
      document.documentElement.setAttribute("data-device", next);
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  const toggleSidebar = useCallback(() => setSidebarOpen((v) => !v), []);

  return (
    <div className="iyu-app" data-device={deviceVariant}>
      <Suspense fallback={<aside className="iyu-sidebar" aria-label="Site" />}>
        <Sidebar
          open={sidebarOpen}
          onClose={closeSidebar}
          availableDomains={availableDomains}
          menuToggleRef={menuToggleRef}
          onExpandLogo={() => setLogoOpen(true)}
        />
      </Suspense>

      <div className="iyu-app__main flex min-h-screen flex-col">
        <Suspense fallback={<div className="h-20" />}>
          <TopBar
            sidebarOpen={sidebarOpen}
            onToggleSidebar={toggleSidebar}
            menuToggleRef={menuToggleRef}
            availableDomains={availableDomains}
            deviceVariant={deviceVariant}
            onExpandLogo={() => setLogoOpen(true)}
          />
        </Suspense>

        <main id="main" className="flex-1">
          {children}
        </main>

        {footer}
      </div>

      <LogoLightbox open={logoOpen} onClose={() => setLogoOpen(false)} />
    </div>
  );
}
