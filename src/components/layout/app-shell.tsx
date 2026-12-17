"use client";

import { Suspense, useCallback, useRef, useState } from "react";
import { Sidebar } from "./sidebar";
import { TopBar } from "./topbar";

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
  const menuToggleRef = useRef<HTMLButtonElement>(null);

  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  const toggleSidebar = useCallback(() => setSidebarOpen((v) => !v), []);

  return (
    <div className="iyu-app">
      <Suspense fallback={<aside className="iyu-sidebar" aria-label="Site" />}>
        <Sidebar
          open={sidebarOpen}
          onClose={closeSidebar}
          availableDomains={availableDomains}
          menuToggleRef={menuToggleRef}
        />
      </Suspense>

      <div className="iyu-app__main flex min-h-screen flex-col">
        <Suspense fallback={<div className="h-20" />}>
          <TopBar
            sidebarOpen={sidebarOpen}
            onToggleSidebar={toggleSidebar}
            menuToggleRef={menuToggleRef}
          />
        </Suspense>

        <main id="main" className="flex-1">
          {children}
        </main>

        {footer}
      </div>
    </div>
  );
}
