"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Send,
  Mic,
  MicOff,
  FolderOpen,
  Cpu,
  Box,
  Compass,
  StickyNote,
  CalendarClock,
  Activity,
  Sparkles,
  LogIn,
  Sliders,
  History,
} from "lucide-react";
import { FEATURES } from "@/lib/flags";
import { PROJECT_TEMPLATES } from "@/lib/workspace/templates";
import { classifyCommandLocal, type CommandIntent } from "@/lib/workspace/command-intent";
import type { WidgetKind } from "@/lib/workspace/customizer/types";
import type { Project } from "@/types/domain";
import {
  getGreeting,
  type ProjectHealthMetrics,
  type UpcomingEntry,
} from "@/lib/workspace/health";
import { IuCoreRing } from "./iu-core-ring";
import { WorkshopBackdrop } from "./workshop-backdrop";
import { CustomizableDesk } from "./customizer/customizable-desk";

export interface BenchNotePreview {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  type: string;
  createdAt: string;
}

export interface CommandDeckProps {
  isAuthenticated: boolean;
  firstName: string;
  projects: Project[];
  activeProject: Project | null;
  health: ProjectHealthMetrics | null;
  upcoming: UpcomingEntry[];
  benchNotes: BenchNotePreview[];
  nextBestStep: string;
}

interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function CommandDeck({
  isAuthenticated,
  firstName,
  projects,
  activeProject,
  health,
  upcoming,
  benchNotes,
  nextBestStep,
}: CommandDeckProps) {
  const router = useRouter();
  const commandInputRef = useRef<HTMLInputElement>(null);
  const assistantInputRef = useRef<HTMLInputElement>(null);

  // Real device date/time & greeting (client-only to avoid SSR mismatch)
  const [deviceNow, setDeviceNow] = useState<{ greeting: string; clock: string } | null>(null);
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const clock = new Intl.DateTimeFormat(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(now);
      setDeviceNow({
        greeting: isAuthenticated
          ? getGreeting(now.getHours(), firstName)
          : "Welcome to Workspace.",
        clock,
      });
    };
    updateClock();
    const timer = window.setInterval(updateClock, 30_000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, firstName]);

  // Short skippable boot sequence (<= 1.2s, once per session, off for reduced motion)
  const [booting, setBooting] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    try {
      if (window.sessionStorage.getItem("ws-booted")) return;
      window.sessionStorage.setItem("ws-booted", "1");
    } catch {
      return;
    }
    queueMicrotask(() => setBooting(true));
  }, []);

  // Separate effect so React Strict Mode re-mounts always re-attach timer & skip listeners
  useEffect(() => {
    if (!booting) return;
    const dismiss = () => setBooting(false);
    const t = window.setTimeout(dismiss, 750);
    window.addEventListener("keydown", dismiss, { once: true });
    window.addEventListener("pointerdown", dismiss, { once: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", dismiss);
      window.removeEventListener("pointerdown", dismiss);
    };
  }, [booting]);

  // Ctrl/Cmd + K focuses bottom command bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        commandInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Inline New Project form (click-triggered, never auto-opened)
  const [customDeskMode, setCustomDeskMode] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTemplateId, setNewTemplateId] = useState("blank");
  const [newCategory, setNewCategory] = useState("robotics");
  const [newBudget, setNewBudget] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/workspace/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          templateId: newTemplateId,
          category: newCategory,
          budgetPaise: newBudget ? Math.round(Number(newBudget) * 100) : null,
          dueDate: newDueDate || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create project");
      router.push(`/workspace/${data.project.id}`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Could not create project");
    } finally {
      setCreating(false);
    }
  };

  // Assistant mini-chat (last 3 messages, real API call)
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [assistantInput, setAssistantInput] = useState("");
  const [commandInput, setCommandInput] = useState("");
  const [assistantWorking, setAssistantWorking] = useState(false);
  const [assistantError, setAssistantError] = useState<string | null>(null);

  const sendToAssistant = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || assistantWorking) return;

      const userMsg: AssistantMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        text,
      };
      setMessages((prev) => [...prev, userMsg].slice(-3));
      setAssistantError(null);

      if (!isAuthenticated) {
        setMessages((prev) =>
          [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: "assistant" as const,
              text: "Sign in to use the IU Core assistant inside Workspace.",
            },
          ].slice(-3)
        );
        return;
      }

      setAssistantWorking(true);
      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            projectId: activeProject?.id,
          }),
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errData.error || "Assistant request failed");
        }
        // /api/ai/chat streams NDJSON events ({ type: "text" | "error" | ... })
        const rawBody = await res.text();
        let replyText = "";
        let streamError: string | null = null;
        for (const line of rawBody.split("\n")) {
          if (!line.trim()) continue;
          try {
            const ev = JSON.parse(line) as { type?: string; content?: string; error?: string; reply?: string; text?: string };
            if (ev.type === "text" && ev.content) replyText += ev.content;
            else if (ev.type === "error" && ev.error) streamError = ev.error;
            else if (typeof ev.reply === "string") replyText = ev.reply;
            else if (typeof ev.text === "string") replyText = ev.text;
          } catch {
            // ignore non-JSON line
          }
        }
        if (streamError && !replyText) {
          throw new Error(streamError);
        }
        const finalText = replyText.trim() || "Response received.";
        setMessages((prev) =>
          [...prev, { id: `a-${Date.now()}`, role: "assistant" as const, text: finalText }].slice(-3)
        );
      } catch (err) {
        setAssistantError(err instanceof Error ? err.message : "Assistant unavailable");
      } finally {
        setAssistantWorking(false);
      }
    },
    [activeProject, assistantWorking, isAuthenticated]
  );

  const localCommandPreview = commandInput.trim()
    ? classifyCommandLocal(commandInput, activeProject?.id).resolved.preview
    : null;

  const executeIntent = async (intent: CommandIntent) => {
    if (intent.intent === "new_project") {
      if (!isAuthenticated) {
        router.push("/sign-in?next=/workspace");
        return;
      }
      if (intent.title) setNewName(intent.title);
      setShowNewProject(true);
      return;
    }
    if (intent.intent === "open_module" || intent.intent === "run_design_check" || intent.intent === "show_bom") {
      if (!activeProject) {
        await sendToAssistant(`Create or select a project first before opening ${intent.preview}.`);
        return;
      }
      const tabName =
        intent.intent === "open_module"
          ? intent.module
          : intent.intent === "run_design_check"
            ? "design_checks"
            : "components";
      router.push(`/workspace/${activeProject.id}?tab=${tabName}`);
      return;
    }
    if (intent.intent === "add_note") {
      if (!isAuthenticated || !activeProject) {
        await sendToAssistant("Sign in and select an active project to save a bench note.");
        return;
      }
      await fetch("/api/workspace/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: activeProject.id,
          type: "note",
          title: intent.text.slice(0, 80),
          content: intent.text,
        }),
      });
      router.refresh();
      return;
    }
    await sendToAssistant(intent.text);
  };

  const handleCommandSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = commandInput.trim();
    if (!raw) return;
    setCommandInput("");

    const local = classifyCommandLocal(raw, activeProject?.id);
    if (local.confident || !isAuthenticated) {
      await executeIntent(local.resolved);
      return;
    }

    try {
      const res = await fetch("/api/workspace/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: raw, activeProjectId: activeProject?.id }),
      });
      const data = await res.json();
      await executeIntent((data.intent as CommandIntent) ?? local.resolved);
    } catch {
      await executeIntent(local.resolved);
    }
  };

  // Optional Voice Input (Web Speech API, click-only, honest fallback)
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);

  const handleVoiceToggle = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNotice("Not supported in this browser");
      return;
    }
    setVoiceNotice(null);
    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setCommandInput(transcript);
        commandInputRef.current?.focus();
      }
    };
    rec.onerror = () => {
      setListening(false);
      setVoiceNotice("Voice capture stopped");
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between pb-20 sm:pb-4">
      <WorkshopBackdrop />
      <div className="ws-scanline" aria-hidden="true" />

      {/* Optional brief boot overlay, skippable */}
      {booting && (
        <div
          data-testid="ws-boot-overlay"
          role="status"
          aria-live="polite"
          onClick={() => setBooting(false)}
          className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center bg-[#07090c]/95 text-[#e8b04a]"
        >
          <IuCoreRing size={120} working />
          <p className="ws-display mt-4 text-sm tracking-widest">IU CORE INITIALIZING</p>
          <p className="mt-2 text-xs text-[#f3ece0]/80">Click or press any key to skip</p>
        </div>
      )}

      {/* Top HUD Bar */}
      <header className="relative z-10 mx-auto w-full max-w-[1440px] px-4 pt-4 sm:px-6">
        <div className="ws-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="sm:hidden">
              <IuCoreRing size={44} working={assistantWorking} compact />
            </div>
            <div className="hidden sm:flex h-8 w-8 items-center justify-center border border-[var(--ws-line)] bg-[var(--ws-gold-soft)]">
              <span className="ws-display text-sm font-bold text-[var(--ws-gold)]">IU</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="ws-display text-base font-bold text-[var(--ws-gold)]">
                  Workspace
                </span>
                <span className="ws-chip">COMMAND DECK</span>
              </div>
              <p className="text-xs text-[var(--ws-text)]" data-testid="ws-greeting">
                {deviceNow ? deviceNow.greeting : isAuthenticated ? `Welcome, ${firstName || "Builder"}.` : "Welcome to Workspace."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="ws-mono text-xs text-[var(--ws-muted)]" data-testid="ws-clock">
              {deviceNow ? deviceNow.clock : ""}
            </span>
            <Link
              href="/history"
              data-testid="ws-all-history"
              className="ws-btn ws-btn--ghost text-xs"
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">All history</span>
            </Link>
            <Link
              href="/workspace/tools"
              data-testid="ws-open-mini-tools"
              className="ws-btn text-xs"
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Engineering Tools</span>
            </Link>
            <button
              type="button"
              data-testid="ws-customize-toggle"
              onClick={() => setCustomDeskMode((v) => !v)}
              className={`ws-btn text-xs ${customDeskMode ? "" : "ws-btn--ghost"}`}
            >
              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{customDeskMode ? "Standard Deck" : "Customize Desk"}</span>
            </button>
            {!isAuthenticated && (
              <Link
                href="/sign-in?next=/workspace"
                data-testid="ws-signin-link"
                className="ws-btn text-xs"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Command Deck Grid or Customizable Desk */}
      <main className="relative z-10 mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
        {customDeskMode ? (
          <CustomizableDesk
            isAuthenticated={isAuthenticated}
            renderCoreWidget={(kind: WidgetKind) => {
              if (kind === "iu_core") {
                return (
                  <div className="flex flex-col items-center justify-center h-full text-center">
                    <IuCoreRing size={160} working={assistantWorking} />
                    <p className="ws-display mt-3 text-sm font-bold">What are we building?</p>
                  </div>
                );
              }
              if (kind === "project_health") {
                return !isAuthenticated ? (
                  <p className="text-xs text-[var(--ws-muted)]">Sign in to view project health.</p>
                ) : !health ? (
                  <p className="text-xs text-[var(--ws-muted)]">No active project. Start one.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    <HealthBar label="Plan" value={health.plan.done} total={health.plan.total} testId="ws-custom-health-plan" />
                    <HealthBar label="Design checks" value={health.designChecks.passed} total={health.designChecks.total} testId="ws-custom-health-checks" />
                    <HealthBar label="Parts" value={health.parts.inStock} total={health.parts.total} testId="ws-custom-health-parts" />
                    <HealthBar label="Tests" value={health.tests.passed} total={health.tests.total} testId="ws-custom-health-tests" />
                  </div>
                );
              }
              if (kind === "quick_actions") {
                return (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button type="button" onClick={() => setShowNewProject(true)} className="ws-btn ws-btn--ghost text-xs">
                      + New Project
                    </button>
                    {activeProject && (
                      <Link href={`/workspace/${activeProject.id}`} className="ws-btn ws-btn--ghost text-xs">
                        Open Project
                      </Link>
                    )}
                  </div>
                );
              }
              if (kind === "upcoming") {
                return upcoming.length === 0 ? (
                  <p className="text-xs text-[var(--ws-muted)]">Nothing scheduled.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {upcoming.map((u) => (
                      <li key={u.id}>
                        <Link href={`/workspace/${u.projectId}`} className="hover:text-[var(--ws-gold)]">
                          {u.projectName}: {u.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                );
              }
              if (kind === "bench_notes") {
                return benchNotes.length === 0 ? (
                  <p className="text-xs text-[var(--ws-muted)]">No notes yet. Add what you learned today.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {benchNotes.map((n) => (
                      <li key={n.id}>{n.title}</li>
                    ))}
                  </ul>
                );
              }
              if (kind === "next_best_step") {
                return <p className="text-xs leading-relaxed">{nextBestStep}</p>;
              }
              if (kind === "assistant") {
                return (
                  <div className="space-y-2 text-xs">
                    {messages.length === 0 ? (
                      <p className="text-[var(--ws-muted)]">Ask IU Core via the bottom command bar.</p>
                    ) : (
                      messages.map((m) => (
                        <p key={m.id}>
                          <strong>{m.role === "user" ? "YOU: " : "IU: "}</strong>
                          {m.text}
                        </p>
                      ))
                    )}
                  </div>
                );
              }
              return activeProject ? (
                <Link href={`/workspace/${activeProject.id}`} className="text-xs text-[var(--ws-gold)] hover:underline">
                  Open {activeProject.name}
                </Link>
              ) : (
                <p className="text-xs text-[var(--ws-muted)]">Select or create a project.</p>
              );
            }}
          />
        ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
          {/* LEFT COLUMN (Desktop) */}
          <div className="contents lg:col-span-4 lg:flex lg:flex-col lg:gap-4">
            {/* 1. Project Health */}
            <section
              aria-labelledby="ws-health-heading"
              data-testid="ws-panel-health"
              className="ws-panel order-2 lg:order-none p-4"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 id="ws-health-heading" className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                  Project Health
                </h2>
                {activeProject && (
                  <Link
                    href={`/workspace/${activeProject.id}`}
                    data-testid="ws-active-project-link"
                    className="ws-mono text-xs text-[var(--ws-gold)] hover:underline truncate max-w-[160px]"
                  >
                    {activeProject.name}
                  </Link>
                )}
              </div>

              {!isAuthenticated ? (
                <div className="space-y-3 text-xs text-[var(--ws-muted)]">
                  <p>Sign in to access your private hardware projects and health metrics.</p>
                  <Link
                    href="/sign-in?next=/workspace"
                    data-testid="ws-health-signin"
                    className="ws-btn ws-btn--ghost text-xs"
                  >
                    Sign in to Workspace
                  </Link>
                </div>
              ) : !health ? (
                <p className="text-xs text-[var(--ws-muted)]" data-testid="ws-health-empty">
                  No active project. Start one.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <HealthBar
                    label="Plan"
                    value={health.plan.done}
                    total={health.plan.total}
                    testId="ws-health-plan"
                  />
                  <HealthBar
                    label="Design checks"
                    value={health.designChecks.passed}
                    total={health.designChecks.total}
                    suffix={
                      health.designChecks.failed > 0
                        ? ` (${health.designChecks.failed} failed)`
                        : undefined
                    }
                    testId="ws-health-checks"
                  />
                  <HealthBar
                    label="Parts"
                    value={health.parts.inStock}
                    total={health.parts.total}
                    testId="ws-health-parts"
                  />
                  <HealthBar
                    label="Tests"
                    value={health.tests.passed}
                    total={health.tests.total}
                    testId="ws-health-tests"
                  />
                </div>
              )}
            </section>

            {/* 2. Quick Actions */}
            <section
              aria-labelledby="ws-actions-heading"
              data-testid="ws-panel-actions"
              className="ws-panel order-3 lg:order-none p-4"
            >
              <h2 id="ws-actions-heading" className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2 mb-3">
                <Compass className="h-4 w-4" aria-hidden="true" />
                Quick Actions
              </h2>

              <div className="grid grid-cols-2 gap-2">
                {FEATURES.workspaceModules.projects && (
                  <button
                    type="button"
                    data-testid="ws-action-new-project"
                    onClick={() => {
                      if (!isAuthenticated) {
                        router.push("/sign-in?next=/workspace");
                        return;
                      }
                      setShowNewProject((v) => !v);
                    }}
                    className="ws-btn ws-btn--ghost justify-start text-xs"
                  >
                    <Plus className="h-3.5 w-3.5 text-[var(--ws-gold)]" aria-hidden="true" />
                    New Project
                  </button>
                )}
                {isAuthenticated && activeProject && (
                  <Link
                    href={`/workspace/${activeProject.id}`}
                    data-testid="ws-action-open-active"
                    className="ws-btn ws-btn--ghost justify-start text-xs"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-[var(--ws-gold)]" aria-hidden="true" />
                    Open Project
                  </Link>
                )}
                {FEATURES.workspaceModules.designCheck && isAuthenticated && activeProject && (
                  <Link
                    href={`/workspace/${activeProject.id}?tab=design_checks`}
                    data-testid="ws-action-design-check"
                    className="ws-btn ws-btn--ghost justify-start text-xs"
                  >
                    Design Check
                  </Link>
                )}
                {FEATURES.workspaceModules.wiring && isAuthenticated && activeProject && (
                  <Link
                    href={`/workspace/${activeProject.id}?tab=wiring`}
                    data-testid="ws-action-wiring"
                    className="ws-btn ws-btn--ghost justify-start text-xs"
                  >
                    Wiring Diagram
                  </Link>
                )}
                {FEATURES.workspaceModules.studio3d && isAuthenticated && activeProject && (
                  <Link
                    href={`/workspace/${activeProject.id}?tab=studio3d`}
                    data-testid="ws-action-3d"
                    className="ws-btn ws-btn--ghost justify-start text-xs"
                  >
                    3D Studio
                  </Link>
                )}
                {FEATURES.workspaceModules.codeStudio && isAuthenticated && activeProject && (
                  <Link
                    href={`/workspace/${activeProject.id}?tab=code`}
                    data-testid="ws-action-code"
                    className="ws-btn ws-btn--ghost justify-start text-xs"
                  >
                    Code Studio
                  </Link>
                )}
                {FEATURES.workspaceModules.parts && isAuthenticated && activeProject && (
                  <Link
                    href={`/workspace/${activeProject.id}?tab=components`}
                    data-testid="ws-action-parts"
                    className="ws-btn ws-btn--ghost justify-start text-xs"
                  >
                    Parts and Order
                  </Link>
                )}
              </div>

              {/* Click-opened inline New Project form */}
              {showNewProject && isAuthenticated && (
                <form
                  onSubmit={handleCreateProject}
                  data-testid="ws-new-project-form"
                  className="mt-3 space-y-2 border-t border-[var(--ws-line)] pt-3"
                >
                  <input
                    type="text"
                    required
                    placeholder="Project title"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    data-testid="ws-new-project-name"
                    className="ws-input text-xs"
                  />
                  <select
                    value={newTemplateId}
                    onChange={(e) => {
                      const tpl = PROJECT_TEMPLATES.find((t) => t.id === e.target.value);
                      setNewTemplateId(e.target.value);
                      if (tpl && tpl.id !== "blank") {
                        setNewCategory(tpl.category);
                        if (!newName.trim()) setNewName(tpl.name);
                      }
                    }}
                    data-testid="ws-new-project-template"
                    aria-label="Project template"
                    className="ws-input text-xs"
                  >
                    {PROJECT_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        Template: {t.name}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      data-testid="ws-new-project-category"
                      className="ws-input text-xs"
                    >
                      <option value="robotics">Robotics</option>
                      <option value="iot">IoT</option>
                      <option value="drone">Drone</option>
                      <option value="embedded">Embedded</option>
                      <option value="automation">Automation</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      placeholder="Budget (INR)"
                      value={newBudget}
                      onChange={(e) => setNewBudget(e.target.value)}
                      data-testid="ws-new-project-budget"
                      className="ws-input text-xs"
                    />
                    <input
                      type="date"
                      value={newDueDate}
                      onChange={(e) => setNewDueDate(e.target.value)}
                      data-testid="ws-new-project-due"
                      aria-label="Target due date"
                      className="ws-input text-xs"
                    />
                  </div>
                  {createError && (
                    <p className="text-xs text-[var(--ws-danger)]">{createError}</p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={creating}
                      data-testid="ws-new-project-submit"
                      className="ws-btn text-xs"
                    >
                      {creating ? "Creating..." : "Create"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewProject(false)}
                      data-testid="ws-new-project-cancel"
                      className="ws-btn ws-btn--ghost text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {isAuthenticated && projects.length > 1 && (
                <div className="mt-3 border-t border-[var(--ws-line)] pt-2">
                  <p className="ws-mono text-[11px] text-[var(--ws-muted)] mb-1">
                    Recent projects ({projects.length})
                  </p>
                  <ul className="space-y-1">
                    {projects.slice(0, 3).map((p) => (
                      <li key={p.id}>
                        <Link
                          href={`/workspace/${p.id}`}
                          data-testid={`ws-project-link-${p.id}`}
                          className="text-xs text-[var(--ws-text)] hover:text-[var(--ws-gold)] flex items-center justify-between"
                        >
                          <span className="truncate">{p.name}</span>
                          <span className="ws-mono text-[10px] text-[var(--ws-muted)] uppercase">
                            {p.status}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* 3. Upcoming */}
            <section
              aria-labelledby="ws-upcoming-heading"
              data-testid="ws-panel-upcoming"
              className="ws-panel order-4 lg:order-none p-4"
            >
              <h2 id="ws-upcoming-heading" className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2 mb-3">
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
                Upcoming
              </h2>

              {!isAuthenticated || upcoming.length === 0 ? (
                <p className="text-xs text-[var(--ws-muted)]" data-testid="ws-upcoming-empty">
                  Nothing scheduled.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {upcoming.map((item) => (
                    <li key={item.id} className="flex items-start justify-between gap-2">
                      <Link
                        href={`/workspace/${item.projectId}`}
                        data-testid={`ws-upcoming-${item.id}`}
                        className="text-[var(--ws-text)] hover:text-[var(--ws-gold)] leading-snug"
                      >
                        <span className="ws-mono text-[10px] text-[var(--ws-amber)] block">
                          {item.projectName}
                        </span>
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* CENTRE COLUMN (IU Core) */}
          <div className="hidden lg:col-span-4 lg:flex lg:flex-col lg:items-center lg:justify-center lg:py-8 text-center">
            <IuCoreRing size={220} working={assistantWorking} />
            <p className="ws-display mt-5 text-xl font-bold text-[var(--ws-text)]">
              What are we building?
            </p>
            <p className="ws-mono mt-1 text-xs text-[var(--ws-gold)]" data-testid="ws-core-status">
              {assistantWorking ? "IU CORE · WORKING" : "IU CORE · READY"}
            </p>
          </div>

          {/* RIGHT COLUMN (Desktop) */}
          <div className="contents lg:col-span-4 lg:flex lg:flex-col lg:gap-4">
            {/* 1. Assistant */}
            <section
              aria-labelledby="ws-assistant-heading"
              data-testid="ws-panel-assistant"
              className="ws-panel order-1 lg:order-none p-4"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 id="ws-assistant-heading" className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Assistant
                </h2>
                <span className="ws-mono text-[11px] text-[var(--ws-muted)]">IU Core</span>
              </div>

              <div className="space-y-2 mb-3 min-h-[60px]" data-testid="ws-assistant-messages">
                {messages.length === 0 ? (
                  <p className="text-xs text-[var(--ws-muted)]">
                    Ask a hardware, wiring, or power question.
                  </p>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`text-xs px-2.5 py-1.5 border ${
                        m.role === "user"
                          ? "border-[var(--ws-line)] bg-[var(--ws-gold-soft)] text-[var(--ws-text)]"
                          : "border-white/10 bg-black/30 text-[var(--ws-text)]"
                      }`}
                    >
                      <span className="ws-mono text-[10px] text-[var(--ws-gold)] mr-1.5">
                        {m.role === "user" ? "YOU:" : "IU:"}
                      </span>
                      <span className="break-words">{m.text}</span>
                    </div>
                  ))
                )}
                {assistantError && (
                  <p className="text-xs text-[var(--ws-danger)]">{assistantError}</p>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = assistantInput;
                  setAssistantInput("");
                  void sendToAssistant(val);
                }}
                className="flex gap-2"
              >
                <input
                  ref={assistantInputRef}
                  type="text"
                  value={assistantInput}
                  onChange={(e) => setAssistantInput(e.target.value)}
                  placeholder="Ask IU Core..."
                  aria-label="Ask IU Core"
                  data-testid="ws-assistant-input"
                  className="ws-input text-xs flex-1"
                />
                <button
                  type="submit"
                  disabled={assistantWorking}
                  data-testid="ws-assistant-send"
                  aria-label="Send message to IU Core"
                  className="ws-btn px-3"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </form>
            </section>

            {/* 2. Bench Notes */}
            <section
              aria-labelledby="ws-notes-heading"
              data-testid="ws-panel-notes"
              className="ws-panel order-6 lg:order-none p-4"
            >
              <h2 id="ws-notes-heading" className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2 mb-3">
                <StickyNote className="h-4 w-4" aria-hidden="true" />
                Bench Notes
              </h2>

              {!isAuthenticated || benchNotes.length === 0 ? (
                <p className="text-xs text-[var(--ws-muted)]" data-testid="ws-notes-empty">
                  No notes yet. Add what you learned today.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {benchNotes.map((n) => (
                    <li key={n.id} className="border-b border-white/10 pb-1.5 last:border-none last:pb-0">
                      <Link
                        href={`/workspace/${n.projectId}`}
                        data-testid={`ws-note-${n.id}`}
                        className="block hover:text-[var(--ws-gold)]"
                      >
                        <span className="font-medium text-[var(--ws-text)]">{n.title}</span>
                        <span className="ws-mono block text-[10px] text-[var(--ws-muted)]">
                          {n.projectName} · {n.type}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 3. Next Best Step */}
            <section
              aria-labelledby="ws-next-heading"
              data-testid="ws-panel-next-step"
              className="ws-panel order-5 lg:order-none p-4"
            >
              <h2 id="ws-next-heading" className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2 mb-2">
                <Cpu className="h-4 w-4" aria-hidden="true" />
                Next Best Step
              </h2>
              <p className="text-xs text-[var(--ws-text)] leading-relaxed" data-testid="ws-next-step-text">
                {nextBestStep}
              </p>
            </section>
          </div>
        </div>
        )}
      </main>

      {/* Bottom Command Bar & Footer Strip */}
      <footer className="relative z-10 mx-auto w-full max-w-[1440px] px-4 pb-2 sm:px-6">
        <form
          onSubmit={handleCommandSubmit}
          className="ws-panel flex items-center gap-2 px-3 py-2"
        >
          <input
            ref={commandInputRef}
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="Speak or type a command… (Ctrl/Cmd+K)"
            aria-label="Workspace command bar"
            data-testid="ws-command-input"
            className="ws-input border-none bg-transparent text-xs sm:text-sm flex-1"
          />
          {localCommandPreview && (
            <span data-testid="ws-command-preview" className="ws-chip hidden sm:inline-flex">
              {localCommandPreview}
            </span>
          )}

          {FEATURES.voice && (
            <button
              type="button"
              onClick={handleVoiceToggle}
              data-testid="ws-voice-btn"
              aria-label={listening ? "Stop listening" : "Start voice input"}
              className={`ws-btn ws-btn--ghost px-2.5 py-1.5 text-xs ${
                listening ? "border-[var(--ws-danger)] text-[var(--ws-danger)]" : ""
              }`}
            >
              {listening ? (
                <>
                  <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Listening...</span>
                </>
              ) : (
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}

          <button
            type="submit"
            disabled={assistantWorking}
            data-testid="ws-command-send"
            className="ws-btn px-3 py-1.5 text-xs"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>

        {voiceNotice && (
          <p
            data-testid="ws-voice-status"
            role="status"
            className="ws-mono mt-1.5 text-[11px] text-[var(--ws-warn)]"
          >
            {voiceNotice}
          </p>
        )}

        <p className="ws-display mt-3 text-center text-[11px] tracking-[0.28em] text-[var(--ws-muted)]">
          PLAN · BUILD · VERIFY
        </p>
      </footer>

      {/* Mobile Bottom Dock (< 640px) */}
      <nav
        aria-label="Workspace mobile dock"
        data-testid="ws-mobile-dock"
        className="sm:hidden fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--ws-line)] bg-[#07090c]/95 px-2 py-2 backdrop-blur-md"
      >
        <button
          type="button"
          data-testid="ws-dock-assistant"
          aria-label="Focus assistant"
          onClick={() => assistantInputRef.current?.focus()}
          className="flex flex-col items-center gap-0.5 text-[10px] text-[var(--ws-gold)]"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Core</span>
        </button>
        <button
          type="button"
          data-testid="ws-dock-new"
          aria-label="New project"
          onClick={() => {
            if (!isAuthenticated) {
              router.push("/sign-in?next=/workspace");
              return;
            }
            setShowNewProject(true);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="flex flex-col items-center gap-0.5 text-[10px] text-[var(--ws-text)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New</span>
        </button>
        {activeProject ? (
          <Link
            href={`/workspace/${activeProject.id}`}
            data-testid="ws-dock-project"
            aria-label="Open active project"
            className="flex flex-col items-center gap-0.5 text-[10px] text-[var(--ws-text)]"
          >
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
            <span>Project</span>
          </Link>
        ) : (
          <Link
            href="/kits"
            data-testid="ws-dock-kits"
            aria-label="Browse kits"
            className="flex flex-col items-center gap-0.5 text-[10px] text-[var(--ws-text)]"
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            <span>Kits</span>
          </Link>
        )}
        <Link
          href="/compatibility"
          data-testid="ws-dock-compat"
          aria-label="Compatibility checker"
          className="flex flex-col items-center gap-0.5 text-[10px] text-[var(--ws-text)]"
        >
          <Activity className="h-4 w-4" aria-hidden="true" />
          <span>Checks</span>
        </Link>
        <Link
          href="/shop"
          data-testid="ws-dock-parts"
          aria-label="Browse parts"
          className="flex flex-col items-center gap-0.5 text-[10px] text-[var(--ws-text)]"
        >
          <Cpu className="h-4 w-4" aria-hidden="true" />
          <span>Parts</span>
        </Link>
      </nav>
    </div>
  );
}

function HealthBar({
  label,
  value,
  total,
  suffix,
  testId,
}: {
  label: string;
  value: number;
  total: number;
  suffix?: string;
  testId: string;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <div data-testid={testId}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[var(--ws-text)]">{label}</span>
        <span className="ws-mono text-[11px] text-[var(--ws-gold)]">
          {value}/{total}
          {suffix ?? ""}
        </span>
      </div>
      <div className="ws-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="ws-bar__fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
