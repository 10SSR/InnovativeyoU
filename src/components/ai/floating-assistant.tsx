"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, Maximize2, Minimize2, Minus, Sparkles, X } from "lucide-react";
import { AssistantPanel } from "./assistant-panel";
import { Button } from "@/components/ui/button";
import { PanelResizeHandles } from "@/components/ui/panel-resize-handles";
import { useResizablePanel } from "@/hooks/use-resizable-panel";

const STORAGE_KEY = "iyu.aiPanel.v1";
const MIN_SIZE = { width: 360, height: 420 };
const DEFAULT_SIZE = { width: 460, height: 430 };

export function FloatingAssistant() {
  const pathname = usePathname();
  const [hasOpened, setHasOpened] = useState(false);
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);

  const launcherRef = useRef<HTMLButtonElement>(null);

  const {
    panelRef,
    size,
    maximized,
    setMaximized,
    isDragging,
    resetSize,
    handleProps,
  } = useResizablePanel({
    min: MIN_SIZE,
    defaultSize: DEFAULT_SIZE,
    maxMargin: 16,
    bottomOffset: 72,
    storageKey: STORAGE_KEY,
    disabled: isMobile,
  });

  // Track mobile breakpoint (< 640px)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const handleOpen = useCallback(() => {
    setHasOpened(true);
    setOpen(true);
  }, []);

  const handleMinimize = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => launcherRef.current?.focus());
  }, []);

  const handleClose = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => launcherRef.current?.focus());
  }, []);

  const toggleLauncher = useCallback(() => {
    if (open) {
      handleMinimize();
    } else {
      handleOpen();
    }
  }, [open, handleMinimize, handleOpen]);

  // Keyboard shortcuts: Esc exits maximized first, then closes; Alt+Shift+M toggles maximize
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;

      if (e.key === "Escape") {
        e.preventDefault();
        if (maximized && !isMobile) {
          setMaximized(false);
        } else {
          handleClose();
        }
        return;
      }

      if (e.altKey && e.shiftKey && (e.key === "M" || e.key === "m") && !isMobile) {
        e.preventDefault();
        setMaximized((m) => !m);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, maximized, isMobile, setMaximized, handleClose]);

  // Focus trap only when maximized on desktop (modal behaviour)
  useEffect(() => {
    if (!open || !maximized || isMobile) return;
    const panel = panelRef.current;
    if (!panel) return;

    // Move focus into the panel if it's currently outside
    if (!panel.contains(document.activeElement)) {
      const firstFocusable = panel.querySelector<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      firstFocusable?.focus();
    }

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);

      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement;

      if (e.shiftKey) {
        if (active === first || !panel.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleTab);
    return () => document.removeEventListener("keydown", handleTab);
  }, [open, maximized, isMobile, panelRef]);

  if (pathname === "/assistant" || pathname === "/ai") return null;

  const isMaximizedDesktop = maximized && !isMobile;
  const fullPageHref = conversationId
    ? `/ai?conversationId=${encodeURIComponent(conversationId)}`
    : "/ai";

  const panelClasses = [
    "iyu-ai-panel",
    isMaximizedDesktop ? "iyu-ai-panel--maximized" : "",
    isDragging ? "iyu-ai-panel--dragging" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const inlineStyle: React.CSSProperties | undefined =
    isMobile || isMaximizedDesktop
      ? undefined
      : {
          width: `${size.width}px`,
          height: `${size.height}px`,
        };

  return (
    <>
      {open && isMaximizedDesktop && (
        <div
          className="iyu-ai-backdrop"
          aria-hidden="true"
          onClick={() => setMaximized(false)}
        />
      )}

      {hasOpened && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Ask InnovativeyoU AI"
          aria-modal={isMaximizedDesktop || isMobile ? "true" : undefined}
          data-theme="ai"
          data-testid="ai-floating-panel"
          data-maximized={isMaximizedDesktop ? "true" : "false"}
          hidden={!open}
          style={open ? inlineStyle : { display: "none" }}
          className={panelClasses}
        >
          <PanelResizeHandles
            handleProps={handleProps}
            onResetSize={resetSize}
            disabled={isMobile || isMaximizedDesktop}
          />

          <div className="iyu-ai-panel__inner">
            <AssistantPanel
              compact
              fillHeight
              onConversationChange={setConversationId}
              onHeaderDoubleClick={() => {
                if (!isMobile) setMaximized((m) => !m);
              }}
              headerActions={
                <>
                  <Link
                    href={fullPageHref}
                    onClick={() => setOpen(false)}
                    aria-label="Open full page"
                    title="Open full page"
                    data-testid="ai-open-full-page"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text transition-colors"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </Link>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleMinimize}
                    aria-label="Minimize AI Assistant"
                    title="Minimize"
                    data-testid="ai-minimize-btn"
                  >
                    <Minus className="h-4 w-4 text-muted" />
                  </Button>

                  {!isMobile && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setMaximized((m) => !m)}
                      aria-label={
                        maximized ? "Restore AI Assistant size" : "Maximize AI Assistant"
                      }
                      title={
                        maximized ? "Restore (Alt+Shift+M)" : "Maximize (Alt+Shift+M)"
                      }
                      data-testid="ai-maximize-btn"
                    >
                      {maximized ? (
                        <Minimize2 className="h-4 w-4 text-muted" />
                      ) : (
                        <Maximize2 className="h-4 w-4 text-muted" />
                      )}
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleClose}
                    aria-label="Close AI Assistant"
                    title="Close (Esc)"
                    data-testid="ai-close-btn"
                  >
                    <X className="h-4 w-4 text-muted" />
                  </Button>
                </>
              }
            />
          </div>
        </div>
      )}

      <button
        ref={launcherRef}
        type="button"
        onClick={toggleLauncher}
        aria-label="Toggle Ask InnovativeyoU AI"
        aria-expanded={open}
        data-testid="ai-launcher-btn"
        className="iyu-ai-launcher inline-flex items-center gap-2 rounded-full bg-ai px-4 py-3 text-sm font-semibold text-ai-fg shadow-lg glow-ai hover:brightness-110 transition-all cursor-pointer"
      >
        <Sparkles className="h-4 w-4" />
        <span className="hidden sm:inline">Ask AI</span>
      </button>
    </>
  );
}
