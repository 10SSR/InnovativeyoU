"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  HelpCircle,
  Redo2,
  Save,
  Share2,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "@/components/ui/toast";

export interface MiniToolFrameProps {
  toolKey: string;
  title: string;
  honestNote: string;
  mobileSupport: "Works on phone" | "Best on a laptop";
  howItWorks: string[];
  whatItCantDo: string[];
  projectName?: string;
  saveStatus?: "idle" | "saving" | "saved" | "local";
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onSaveToProject?: () => void;
  leftPanel?: ReactNode;
  rightPanel?: ReactNode;
  bottomPanel?: ReactNode;
  children: ReactNode;
  toolbarExtras?: ReactNode;
}

/**
 * Shared Tool Frame for every Workspace "Mini" Engineering Tool.
 * Desktop: top bar + left tools/parts + centre canvas + right inspector + bottom results/code.
 * Mobile: collapses into bottom tabs cleanly.
 */
export function MiniToolFrame({
  toolKey,
  title,
  honestNote,
  mobileSupport,
  howItWorks,
  whatItCantDo,
  projectName = "Standalone session",
  saveStatus = "local",
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onSaveToProject,
  leftPanel,
  rightPanel,
  bottomPanel,
  children,
  toolbarExtras,
}: MiniToolFrameProps) {
  const [showHelp, setShowHelp] = useState(false);
  const [mobileTab, setMobileTab] = useState<"main" | "left" | "right" | "bottom">("main");

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast("Tool link copied", { type: "success" });
    } catch {
      toast("Copy the URL from your address bar to share", { type: "info" });
    }
  };

  return (
    <div
      className="mx-auto flex min-h-[calc(100vh-88px)] max-w-[1640px] flex-col gap-3 px-3 py-4 sm:px-5"
      data-testid={`mini-${toolKey}-frame`}
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/workspace/tools"
            data-testid={`mini-${toolKey}-back-launcher`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border hover:bg-muted/10"
            aria-label="Back to Engineering Tools"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-base font-bold leading-tight">{title}</h1>
              <span className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted">
                {projectName}
              </span>
              <span className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted">
                {saveStatus === "saving"
                  ? "Saving…"
                  : saveStatus === "saved"
                    ? "Saved"
                    : saveStatus === "local"
                      ? "Local draft"
                      : "Ready"}
              </span>
            </div>
            <p className="text-[11px] text-muted" data-testid={`mini-${toolKey}-honest-note`}>
              {honestNote}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {toolbarExtras}
          {onUndo && (
            <button
              type="button"
              data-testid={`mini-${toolKey}-undo`}
              disabled={!canUndo}
              onClick={onUndo}
              className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1.5 hover:bg-muted/10 disabled:opacity-40"
              aria-label="Undo"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
          )}
          {onRedo && (
            <button
              type="button"
              data-testid={`mini-${toolKey}-redo`}
              disabled={!canRedo}
              onClick={onRedo}
              className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1.5 hover:bg-muted/10 disabled:opacity-40"
              aria-label="Redo"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          )}
          {onSaveToProject && (
            <button
              type="button"
              data-testid={`mini-${toolKey}-save-project`}
              onClick={onSaveToProject}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 font-medium text-primary-fg hover:opacity-90"
            >
              <Save className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Add to project</span>
            </button>
          )}
          <button
            type="button"
            data-testid={`mini-${toolKey}-help-btn`}
            onClick={() => setShowHelp((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1.5 hover:bg-muted/10"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Help</span>
          </button>
          <button
            type="button"
            data-testid={`mini-${toolKey}-share-btn`}
            onClick={handleShare}
            className="inline-flex items-center gap-1 rounded-full border border-border p-1.5 hover:bg-muted/10"
            aria-label="Share link"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Gentle mobile honesty banner for heavy laptop tools */}
      {mobileSupport === "Best on a laptop" && (
        <div className="rounded-xl border border-border bg-surface px-3 py-2 text-[11px] text-muted lg:hidden">
          Best on a laptop — showing simplified tabbed view so you can still inspect and tweak on a phone.
        </div>
      )}

      {/* Honest Help Panel */}
      {showHelp && (
        <section
          data-testid={`mini-${toolKey}-help-panel`}
          className="rounded-2xl border border-border bg-surface p-4 text-xs space-y-2"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">How this works and what it can&apos;t do</h2>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="rounded-full p-1 hover:bg-muted/10"
              aria-label="Close help"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="font-medium mb-1">How it works</div>
              <ul className="list-disc pl-4 space-y-1 text-muted">
                {howItWorks.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-medium mb-1">What it can&apos;t do (limits)</div>
              <ul className="list-disc pl-4 space-y-1 text-muted">
                {whatItCantDo.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Main Workspace Grid */}
      <div
        className={`grid flex-1 gap-3 ${
          leftPanel && rightPanel
            ? "lg:grid-cols-[260px_minmax(0,1fr)_300px]"
            : leftPanel
              ? "lg:grid-cols-[260px_minmax(0,1fr)]"
              : rightPanel
                ? "lg:grid-cols-[minmax(0,1fr)_300px]"
                : ""
        }`}
      >
        {leftPanel && (
          <aside className={mobileTab === "left" ? "block" : "hidden lg:block"}>
            {leftPanel}
          </aside>
        )}

        <main className={mobileTab === "main" ? "block min-w-0" : "hidden lg:block min-w-0"}>
          {children}
        </main>

        {rightPanel && (
          <aside className={mobileTab === "right" ? "block" : "hidden lg:block"}>
            {rightPanel}
          </aside>
        )}
      </div>

      {/* Bottom Results / Code / Console */}
      {bottomPanel && (
        <section className={mobileTab === "bottom" ? "block" : "hidden lg:block"}>
          {bottomPanel}
        </section>
      )}

      {/* Mobile Bottom Tabs */}
      {(leftPanel || rightPanel || bottomPanel) && (
        <nav
          aria-label="Tool panels"
          className="sticky bottom-2 z-20 flex gap-1 rounded-full border border-border bg-surface/95 p-1 text-xs backdrop-blur lg:hidden"
        >
          <button
            type="button"
            data-testid={`mini-${toolKey}-tab-main`}
            onClick={() => setMobileTab("main")}
            className={`flex-1 rounded-full py-2 font-medium ${
              mobileTab === "main" ? "bg-primary text-primary-fg" : "text-muted"
            }`}
          >
            Canvas
          </button>
          {leftPanel && (
            <button
              type="button"
              data-testid={`mini-${toolKey}-tab-left`}
              onClick={() => setMobileTab("left")}
              className={`flex-1 rounded-full py-2 font-medium ${
                mobileTab === "left" ? "bg-primary text-primary-fg" : "text-muted"
              }`}
            >
              Tools
            </button>
          )}
          {rightPanel && (
            <button
              type="button"
              data-testid={`mini-${toolKey}-tab-right`}
              onClick={() => setMobileTab("right")}
              className={`flex-1 rounded-full py-2 font-medium ${
                mobileTab === "right" ? "bg-primary text-primary-fg" : "text-muted"
              }`}
            >
              Inspect
            </button>
          )}
          {bottomPanel && (
            <button
              type="button"
              data-testid={`mini-${toolKey}-tab-bottom`}
              onClick={() => setMobileTab("bottom")}
              className={`flex-1 rounded-full py-2 font-medium ${
                mobileTab === "bottom" ? "bg-primary text-primary-fg" : "text-muted"
              }`}
            >
              Output
            </button>
          )}
        </nav>
      )}
    </div>
  );
}
