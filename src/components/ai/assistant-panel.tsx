"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Sparkles,
  Send,
  Copy,
  Check,
  ShoppingCart,
  Cpu,
  BookmarkPlus,
  Trash2,
  History,
  Plus,
  Search,
  Pencil,
  X,
  MessageSquare,
  FileText,
} from "lucide-react";
import type { Product } from "@/types/domain";
import { formatINR } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { useCartStore } from "@/stores/cart-store";
import { usePartsListStore } from "@/stores/parts-list-store";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { NotifyMeButton } from "@/components/shop/notify-me-button";
import { ListPlus } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { SignupGateModal } from "./signup-gate-modal";
import { GuideCard, type GuideCardState } from "./guide-card";
import { ReviewBoardSummary, ReviewStageChips } from "./review-board-badge";
import type { PublicReviewMeta, StageEvent } from "@/lib/review-board/types";
import { filterAndSortChatProducts } from "@/lib/reliability/catalogue-hygiene";
import { HistoryPanel } from "@/components/history/history-panel";
import { useHistory } from "@/hooks/use-history";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  products?: Product[];
  isError?: boolean;
  isGuestGate?: boolean;
  reviewMeta?: PublicReviewMeta;
  activeStage?: StageEvent | null;
}

interface ConversationItem {
  id: string;
  title: string;
  updatedAt: string;
  messageCount: number;
}

function formatRelativeDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function CodeBlock({ children, className }: { children: React.ReactNode; className?: string }) {
  const [copied, setCopied] = useState(false);
  const text = String(children).replace(/\n$/, "");
  const isInline = !className && !text.includes("\n");

  if (isInline) {
    return (
      <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-primary">
        {children}
      </code>
    );
  }

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-border bg-bg">
      <div className="flex items-center justify-between border-b border-border bg-surface-2 px-3 py-1.5 text-[11px] text-muted">
        <span className="font-mono">{className?.replace("language-", "") || "code"}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          className="inline-flex items-center gap-1 hover:text-text"
        >
          {copied ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs font-mono leading-relaxed">
        <code>{text}</code>
      </pre>
    </div>
  );
}

export function AssistantPanel({
  initialPrompt = "",
  initialConversationId,
  productSlug,
  projectId,
  compact = false,
  fillHeight = false,
  headerActions,
  onHeaderDoubleClick,
  onConversationChange,
}: {
  initialPrompt?: string;
  initialConversationId?: string;
  productSlug?: string;
  projectId?: string;
  compact?: boolean;
  fillHeight?: boolean;
  headerActions?: React.ReactNode;
  onHeaderDoubleClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onConversationChange?: (conversationId: string | null) => void;
}) {
  const isShopLive = useIsShopLive();
  const addPartsItem = usePartsListStore((s) => s.addItem);
  const addItem = useCartStore((s) => s.addItem);
  const addKit = useCartStore((s) => s.addKit);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState(initialPrompt);
  const [streaming, setStreaming] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(
    initialConversationId ?? null
  );
  const [guestGateReached, setGuestGateReached] = useState(false);
  const [signupModalOpen, setSignupModalOpen] = useState(false);

  // History sidebar / drawer state
  const [historyOpen, setHistoryOpen] = useState(!compact);
  // Reuse existing Ask IU chat history storage via shared HistoryPanel (no duplicate copy)
  const chatHistory = useHistory({ tool: "ask-iu" });
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [guideCards, setGuideCards] = useState<Record<string, GuideCardState>>({});

  const endRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const msgCounter = useRef(0);

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  useEffect(() => {
    onConversationChange?.(conversationId);
  }, [conversationId, onConversationChange]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || messages.length === 0) return;
    // Scroll ONLY the inner chat container, and only if the user is already near the bottom.
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom <= 140) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [messages]);

  const fetchConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/ai/conversations");
      if (!res.ok) return;
      const data = (await res.json()) as {
        conversations?: ConversationItem[];
        isAuthenticated?: boolean;
        code?: string;
      };
      setConversations(data.conversations ?? []);
      const authed = Boolean(data.isAuthenticated);
      setIsAuthenticated(authed);
      if (authed) {
        setGuestGateReached(false);
        setSignupModalOpen(false);
      } else if (data.code === "SIGNUP_REQUIRED") {
        setGuestGateReached(true);
      }
      void chatHistory.refresh();
    } catch {
      // ignore
    } finally {
      setLoadingHistory(false);
    }
  }, [chatHistory]);

  useEffect(() => {
    let active = true;
    fetch("/api/ai/conversations")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            conversations?: ConversationItem[];
            isAuthenticated?: boolean;
            code?: string;
          } | null
        ) => {
          if (!active || !data) return;
          setConversations(data.conversations ?? []);
          const authed = Boolean(data.isAuthenticated);
          setIsAuthenticated(authed);
          if (authed) {
            setGuestGateReached(false);
            setSignupModalOpen(false);
          } else if (data.code === "SIGNUP_REQUIRED") {
            setGuestGateReached(true);
            setSignupModalOpen(true);
          }
        }
      )
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!initialConversationId) return;
    let active = true;
    fetch(`/api/ai/conversations/${encodeURIComponent(initialConversationId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            conversation: ConversationItem;
            messages: Array<{
              id: string;
              role: "user" | "model";
              content: string;
              productCards?: Product[];
            }>;
          } | null
        ) => {
          if (!active || !data) return;
          setConversationId(data.conversation.id);
          setMessages(
            data.messages.map((m) => ({
              id: m.id,
              role: m.role === "user" ? "user" : "assistant",
              content: m.content,
              products: m.productCards,
            }))
          );
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialConversationId]);

  const startNewChat = () => {
    if (streaming) return;
    setMessages([]);
    setConversationId(null);
    if (compact) setHistoryOpen(false);
  };

  const openConversation = async (id: string) => {
    if (streaming) return;
    try {
      const res = await fetch(`/api/ai/conversations/${encodeURIComponent(id)}`);
      if (!res.ok) {
        toast("Could not load conversation", { type: "error" });
        return;
      }
      const data = (await res.json()) as {
        conversation: ConversationItem;
        messages: Array<{
          id: string;
          role: "user" | "model";
          content: string;
          productCards?: Product[];
        }>;
      };
      setConversationId(data.conversation.id);
      setMessages(
        data.messages.map((m) => ({
          id: m.id,
          role: m.role === "user" ? "user" : "assistant",
          content: m.content,
          products: m.productCards,
        }))
      );
      if (compact) setHistoryOpen(false);
    } catch {
      toast("Could not load conversation", { type: "error" });
    }
  };

  const handleRenameConversation = async (id: string) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    try {
      const res = await fetch(`/api/ai/conversations/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      if (res.ok) {
        setConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, title: trimmed } : c))
        );
      }
    } finally {
      setEditingId(null);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      const res = await fetch(`/api/ai/conversations/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setConversations((prev) => prev.filter((c) => c.id !== id));
        if (conversationId === id) {
          setMessages([]);
          setConversationId(null);
        }
      }
    } catch {
      toast("Failed to delete chat", { type: "error" });
    } finally {
      setConfirmDeleteId(null);
    }
  };

  const generateGuideForMessage = async (
    messageId: string,
    promptText: string,
    existingGuideId?: string
  ) => {
    setGuideCards((prev) => ({
      ...prev,
      [messageId]: {
        messageId,
        prompt: promptText,
        status: "generating",
        stageMessage: "Writing guide...",
        guideId: existingGuideId,
      },
    }));

    try {
      const res = await fetch("/api/guides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: promptText.slice(0, 2000),
          conversationId,
          guideId: existingGuideId,
        }),
      });

      if (res.status === 401) {
        setGuideCards((prev) => ({
          ...prev,
          [messageId]: {
            messageId,
            prompt: promptText,
            status: "signin_required",
          },
        }));
        return;
      }

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setGuideCards((prev) => ({
          ...prev,
          [messageId]: {
            messageId,
            prompt: promptText,
            status: "error",
            error: errData.error || "Could not create PDF guide.",
          },
        }));
        return;
      }

      if (!res.body) {
        throw new Error("No stream");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const event = JSON.parse(line) as {
              type: string;
              message?: string;
              guideId?: string;
              title?: string;
              downloadUrl?: string;
              warnings?: string[];
              blockers?: string[];
              error?: string;
              guide?: GuideCardState["guide"];
              remainingToday?: number;
            };
            if (event.type === "stage") {
              setGuideCards((prev) => ({
                ...prev,
                [messageId]: {
                  ...prev[messageId]!,
                  status: "generating",
                  stageMessage: event.message,
                },
              }));
            } else if (event.type === "done") {
              setGuideCards((prev) => ({
                ...prev,
                [messageId]: {
                  messageId,
                  prompt: promptText,
                  status: "ready",
                  guideId: event.guideId,
                  title: event.title,
                  downloadUrl: event.downloadUrl,
                  warnings: event.warnings,
                  guide: event.guide,
                  remainingToday: event.remainingToday,
                },
              }));
            } else if (event.type === "error") {
              setGuideCards((prev) => ({
                ...prev,
                [messageId]: {
                  messageId,
                  prompt: promptText,
                  status: "error",
                  error: event.error || "Guide generation failed.",
                  blockers: event.blockers,
                },
              }));
            }
          } catch {
            // ignore partial line
          }
        }
      }
    } catch {
      setGuideCards((prev) => ({
        ...prev,
        [messageId]: {
          messageId,
          prompt: promptText,
          status: "error",
          error: "Network error while generating guide. Please retry.",
        },
      }));
    }
  };

  const buildProjectBrief = (msg: ChatMessage): string => {
    const prodLines = (msg.products ?? [])
      .map((p) =>
        isShopLive && (p.price_paise ?? 0) > 0
          ? `- ${p.name} (SKU: ${p.sku}, INR ${Math.round(p.price_paise / 100)})`
          : `- ${p.name} (SKU: ${p.sku})`
      )
      .join("\n");
    const body = msg.content.slice(0, 1400);
    return prodLines ? `${body}\n\nRecommended Catalogue Parts:\n${prodLines}` : body;
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || streaming) return;
    if (guestGateReached) {
      setSignupModalOpen(true);
      return;
    }

    // Command route: any request to make/create/export/download a PDF guide (including bare "pdf")
    if (
      /^pdf(\s+guide)?$/i.test(text) ||
      /\b(make|create|generate|export|download|give\s+me|want|need)\b.*\bpdf\b/i.test(text) ||
      /\bpdf\s+guide\b/i.test(text)
    ) {
      const lastProjectMsg = [...messages]
        .reverse()
        .find(
          (m) =>
            m.role === "assistant" &&
            !m.isError &&
            !m.isGuestGate &&
            m.content.trim().length > 80 &&
            !/^I've generated your complete/i.test(m.content.trim())
        );
      if (lastProjectMsg) {
        setInput("");
        void generateGuideForMessage(lastProjectMsg.id, buildProjectBrief(lastProjectMsg));
        return;
      }
      // If user only typed "pdf" with no prior project, ask which project instead of guessing
      if (/^(make|create|generate|export|download|give\s+me)?\s*(a\s+)?pdf(\s+guide)?$/i.test(text)) {
        const seq = ++msgCounter.current;
        setMessages((prev) => [
          ...prev,
          { id: `u-${seq}`, role: "user", content: text },
          {
            id: `a-${seq}`,
            role: "assistant",
            content:
              "Which project should the guide cover? Describe the project (for example: *Obstacle-avoiding robot with Arduino Uno*) or ask me for a project plan first, then click **Create PDF guide**.",
          },
        ]);
        setInput("");
        return;
      }
      // User included the project topic in the PDF request itself (e.g. "make a pdf for ESP32 weather station")
      const seq = ++msgCounter.current;
      const uId = `u-${seq}`;
      const aId = `a-${seq}`;
      setMessages((prev) => [
        ...prev,
        { id: uId, role: "user", content: text },
        { id: aId, role: "assistant", content: `Creating a step-by-step PDF guide for: **${text}**` },
      ]);
      setInput("");
      void generateGuideForMessage(aId, text);
      return;
    }

    const seq = ++msgCounter.current;
    const userMsg: ChatMessage = {
      id: `u-${seq}`,
      role: "user",
      content: text,
    };
    const assistantId = `a-${seq}`;
    const history = messages
      .filter((m) => !m.isError && !m.isGuestGate && m.content.trim().length > 0)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantId, role: "assistant", content: "" },
    ]);
    setInput("");
    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          history,
          conversationId,
          projectId: projectId ?? null,
          productSlug: productSlug ?? null,
        }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({
          error: "We're getting a lot of requests right now. Please try again in a moment.",
        }))) as { code?: string; error?: string };

        if (err.code === "SIGNUP_REQUIRED") {
          setMessages((prev) =>
            prev.filter((m) => m.id !== userMsg.id && m.id !== assistantId)
          );
          setGuestGateReached(true);
          setSignupModalOpen(true);
          return;
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content:
                    err.error ??
                    "We're getting a lot of requests right now. Please try again in a moment.",
                  isError: true,
                }
              : m
          )
        );
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) return;

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as {
            type: string;
            content?: string;
            items?: Product[];
            conversationId?: string;
            message?: string;
            error?: string;
            stage?: StageEvent["stage"];
            label?: string;
            meta?: PublicReviewMeta;
          };

          if (event.type === "stage" && event.stage && event.label) {
            const ev: StageEvent = { stage: event.stage, label: event.label };
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, activeStage: ev } : m))
            );
          } else if (event.type === "review" && event.meta) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, reviewMeta: event.meta, activeStage: null }
                  : m
              )
            );
          } else if (event.type === "text" && event.content) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: m.content + event.content, activeStage: null }
                  : m
              )
            );
          } else if (event.type === "products" && event.items) {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, products: event.items } : m))
            );
          } else if (event.type === "conversation" && event.conversationId) {
            setConversationId(event.conversationId);
            void fetchConversations();
          } else if (event.type === "error" && event.error) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: event.error!, isError: true } : m
              )
            );
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId && !m.content
              ? { ...m, content: "Stopped generating." }
              : m
          )
        );
        return;
      }
      toast("Connection error", { type: "error" });
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleSaveToProject = async (content: string) => {
    try {
      const res = await fetch("/api/workspace/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: projectId || undefined,
          type: "ai_summary",
          title: `AI Engineering Note (${new Date().toLocaleDateString("en-IN")})`,
          content,
        }),
      });
      if (res.status === 401) {
        toast("Sign in to save notes to your workspace", { type: "info" });
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast("Saved to project workspace!", { type: "success" });
    } catch (err) {
      toast("Could not save to project", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    }
  };

  const filteredConversations = conversations.filter((c) =>
    historySearch.trim()
      ? c.title.toLowerCase().includes(historySearch.trim().toLowerCase())
      : true
  );

  const returnPath = conversationId
    ? `/assistant?conversationId=${encodeURIComponent(conversationId)}`
    : "/assistant";
  const signUpHref = `/sign-up?next=${encodeURIComponent(returnPath)}`;
  const signInHref = `/sign-in?next=${encodeURIComponent(returnPath)}`;

  const starters = [
    "Build an obstacle-avoiding robot with ESP32 under ₹2,000",
    "Can I connect HC-SR04 directly to ESP32? Show wiring table",
    "Write Arduino code for L298N + 2 DC motors with safety checks",
  ];

  const historySidebarContent = (
    <div className="flex h-full flex-col bg-surface-2/60">
      <div className="flex items-center justify-between gap-2 border-b border-border p-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={startNewChat}
          className="flex-1 justify-start gap-2"
        >
          <Plus className="h-4 w-4" />
          New chat
        </Button>
        {compact && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setHistoryOpen(false)}
            aria-label="Close history"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      <div className="p-2.5 border-b border-border">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
          <input
            type="search"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder="Search chats..."
            aria-label="Search chat history"
            className="h-8 w-full rounded-lg border border-border bg-bg pl-8 pr-2.5 text-xs text-text placeholder:text-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ai"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {loadingHistory && conversations.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-muted">Loading history...</p>
        ) : filteredConversations.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-muted">
            {historySearch ? "No matching chats" : "No saved chats yet"}
          </p>
        ) : (
          filteredConversations.map((conv) => {
            const isActive = conversationId === conv.id;
            const isEditing = editingId === conv.id;
            const isConfirmingDelete = confirmDeleteId === conv.id;

            return (
              <div
                key={conv.id}
                className={`group rounded-xl border px-2.5 py-2 text-xs transition-colors ${
                  isActive
                    ? "border-ai/40 bg-ai/10 text-text"
                    : "border-transparent hover:bg-bg/70 text-text"
                }`}
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleRenameConversation(conv.id);
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      autoFocus
                      maxLength={100}
                      className="h-7 flex-1 rounded border border-border bg-bg px-2 text-xs text-text focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ai"
                    />
                    <button
                      type="submit"
                      aria-label="Save title"
                      className="rounded p-1 text-success hover:bg-surface-2"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancel rename"
                      className="rounded p-1 text-muted hover:bg-surface-2"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : isConfirmingDelete ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-danger font-medium">Delete chat?</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDeleteConversation(conv.id)}
                        className="rounded bg-danger/15 px-2 py-0.5 text-[11px] font-medium text-danger hover:bg-danger/25"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded px-1.5 py-0.5 text-[11px] text-muted hover:bg-surface-2"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => void openConversation(conv.id)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 text-muted" />
                        <span className="truncate font-medium">{conv.title}</span>
                      </div>
                      <p className="mt-0.5 pl-5 text-[10px] text-muted">
                        {formatRelativeDate(conv.updatedAt)}
                      </p>
                    </button>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(conv.id);
                          setEditingTitle(conv.title);
                          setConfirmDeleteId(null);
                        }}
                        aria-label="Rename chat"
                        className="rounded p-1 text-muted hover:bg-surface-2 hover:text-text"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(conv.id);
                          setEditingId(null);
                        }}
                        aria-label="Delete chat"
                        className="rounded p-1 text-muted hover:bg-surface-2 hover:text-danger"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {!loadingHistory && !isAuthenticated && (
        <div className="border-t border-border px-3 py-2 text-[11px] text-muted">
          <Link href={signUpHref} className="text-ai hover:underline">
            Sign up free
          </Link>{" "}
          to save your chats permanently.
        </div>
      )}
    </div>
  );

  return (
    <div
      data-theme="ai"
      className={`relative flex overflow-hidden border border-border bg-surface ${
        fillHeight
          ? "h-full w-full rounded-none sm:rounded-2xl"
          : compact
            ? "h-[520px] rounded-2xl"
            : "h-[72vh] min-h-[540px] rounded-2xl"
      }`}
    >
      {/* Shared left History panel (reuses existing /api/ai/conversations directly) */}
      {!compact && (
        <div className="hidden md:flex shrink-0 p-2 border-r border-border bg-bg/40">
          <HistoryPanel
            tool="ask-iu"
            items={chatHistory.items}
            activeId={conversationId}
            loading={loadingHistory && chatHistory.items.length === 0}
            errorRetrying={chatHistory.errorRetrying}
            offlineFallback={chatHistory.offlineFallback}
            isGuest={!isAuthenticated}
            title="History"
            emptyCtaLabel="Start your first chat"
            onSelect={(item) => void openConversation(item.id)}
            onNew={startNewChat}
            onRename={chatHistory.rename}
            onTogglePin={chatHistory.togglePin}
            onDelete={async (item) => {
              await chatHistory.softDelete(item);
              if (conversationId === item.id) {
                setMessages([]);
                setConversationId(null);
              }
            }}
            onRestore={chatHistory.restore}
            onHardDelete={async (item) => {
              await chatHistory.hardDelete(item);
              setConversations((prev) => prev.filter((c) => c.id !== item.id));
              if (conversationId === item.id) {
                setMessages([]);
                setConversationId(null);
              }
            }}
            onRetry={() => void chatHistory.refresh()}
            className="h-full border-0 bg-transparent p-1"
          />
        </div>
      )}

      {/* Drawer overlay for compact widget or mobile */}
      {historyOpen && (
        <div
          className={`${
            compact ? "flex" : "flex md:hidden"
          } absolute inset-y-0 left-0 z-20 w-64 flex-col border-r border-border bg-surface shadow-xl`}
        >
          {historySidebarContent}
        </div>
      )}

      {/* Main Chat Column */}
      <div className="flex flex-1 flex-col min-w-0 min-h-0">
        {/* Top bar */}
        <div
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest('button, a, input, [role="button"]')) {
              return;
            }
            onHeaderDoubleClick?.(e);
          }}
          className="flex shrink-0 items-center justify-between border-b border-border px-3 py-2.5 sm:px-4 sm:py-3 select-none"
        >
          <div className="flex min-w-0 items-center gap-2">
            {compact && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setHistoryOpen((o) => !o)}
                title="Toggle chat history"
                aria-label="Toggle chat history"
              >
                <History className="h-4 w-4 text-muted" />
              </Button>
            )}
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ai/15 text-ai">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-heading text-sm font-semibold">Ask IU</p>
              <p className="truncate text-[11px] text-muted">
                Grounded in real catalogue &amp; compatibility rules
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {messages.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={startNewChat}
                title="New chat"
                aria-label="New chat"
              >
                <Plus className="h-4 w-4 text-muted" />
              </Button>
            )}
            {headerActions}
          </div>
        </div>

        {/* Messages */}
        <div
          ref={scrollContainerRef}
          data-testid="ai-messages-list"
          className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4"
        >
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center max-w-lg mx-auto space-y-4">
              <Sparkles className="h-10 w-10 text-ai/70" />
              <div>
                <h3 className="font-heading text-lg font-semibold">
                  Your Hardware &amp; Embedded Co-Engineer
                </h3>
                <p className="mt-1 text-xs text-muted">
                  Ask for BOMs in INR, wiring pin tables, Arduino/ESP32 code, or safety checks.
                </p>
              </div>
              <div className="flex flex-col gap-2 w-full">
                {starters.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => sendMessage(s)}
                    className="rounded-xl border border-border bg-bg px-3.5 py-2.5 text-left text-xs text-text hover:border-ai transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col gap-2 ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                {msg.isGuestGate ? (
                  <div className="w-full rounded-2xl border border-ai/30 bg-ai/10 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <Sparkles className="h-5 w-5 text-ai shrink-0 mt-0.5" />
                      <p className="text-sm font-medium text-text">{msg.content}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pl-7">
                      <Link href="/sign-up">
                        <Button type="button" variant="ai" size="sm">
                          Sign up
                        </Button>
                      </Link>
                      <Link href="/sign-in?next=/assistant">
                        <Button type="button" variant="outline" size="sm">
                          Sign in
                        </Button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm ${
                      msg.role === "user"
                        ? "bg-primary/15 border border-primary/30 text-text"
                        : "bg-bg border border-border text-text w-full"
                    }`}
                  >
                    {msg.role === "user" ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <>
                        {msg.activeStage && !msg.content && (
                          <ReviewStageChips activeStage={msg.activeStage} />
                        )}
                        <div className="prose prose-sm dark:prose-invert max-w-none space-y-2 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-border [&_th]:bg-surface-2 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:text-xs [&_td]:border [&_td]:border-border [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:text-xs">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              code: ({ className, children }) => (
                                <CodeBlock className={className}>{children}</CodeBlock>
                              ),
                            }}
                          >
                            {msg.content ||
                              (streaming && !msg.activeStage
                                ? "Thinking & checking catalogue..."
                                : "")}
                          </ReactMarkdown>
                        </div>
                        {msg.reviewMeta && (
                          <ReviewBoardSummary
                            meta={msg.reviewMeta}
                            onRetry={() => {
                              const prevUser = [...messages]
                                .slice(0, messages.findIndex((m) => m.id === msg.id))
                                .reverse()
                                .find((m) => m.role === "user");
                              if (prevUser) void sendMessage(prevUser.content);
                            }}
                          />
                        )}
                      </>
                    )}

                    {msg.role === "assistant" &&
                      msg.content &&
                      !streaming &&
                      !msg.isError &&
                      msg.reviewMeta?.outcome !== "blocked" && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
                        <button
                          type="button"
                          data-testid="ai-create-guide"
                          onClick={() => generateGuideForMessage(msg.id, buildProjectBrief(msg))}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-ai/15 px-2.5 py-1 text-xs font-medium text-ai hover:bg-ai/25"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Create PDF guide
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveToProject(msg.content)}
                          className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-primary"
                        >
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          Save to Project
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {guideCards[msg.id] && (
                  <GuideCard
                    state={guideCards[msg.id]!}
                    onRegenerate={() =>
                      generateGuideForMessage(
                        msg.id,
                        guideCards[msg.id]!.prompt,
                        guideCards[msg.id]!.guideId
                      )
                    }
                  />
                )}

                {/* Catalogue Product Cards inside chat */}
                {msg.products && msg.products.length > 0 && (
                  <div className="grid w-full gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {msg.products.map((prod) => (
                      <div
                        key={prod.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-2 p-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-bg overflow-hidden">
                            {prod.product_images?.[0] ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={prod.product_images[0].url}
                                alt={prod.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Cpu className="h-4 w-4 text-muted" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <Link
                              href={`/products/${prod.slug}`}
                              className="font-medium truncate block hover:text-primary"
                            >
                              {prod.name}
                            </Link>
                            <div className="flex items-center gap-2 text-[11px] text-muted">
                              {isShopLive ? (
                                prod.stock_qty > 0 && (prod.price_paise ?? 0) > 0 ? (
                                  <>
                                    <span className="font-mono text-text">
                                      {formatINR(prod.price_paise)}
                                    </span>
                                    <span>&bull;</span>
                                    <span className="text-success">In Stock</span>
                                  </>
                                ) : (
                                  <span>Out of stock</span>
                                )
                              ) : (
                                <span
                                  className="font-medium text-amber-600 dark:text-amber-400"
                                  data-testid="ai-card-coming-soon"
                                >
                                  Coming soon
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        {isShopLive ? (
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            disabled={prod.stock_qty <= 0}
                            onClick={() => {
                              addItem({
                                productId: prod.id,
                                slug: prod.slug,
                                name: prod.name,
                                sku: prod.sku,
                                pricePaise: prod.price_paise,
                                mrpPaise: prod.mrp_paise,
                                gstRate: Number(prod.gst_rate ?? 18),
                                imageUrl: prod.product_images?.[0]?.url ?? null,
                                stockQty: prod.stock_qty,
                              });
                              toast("Added to cart", { description: prod.name, type: "success" });
                              setDrawerOpen(true);
                            }}
                            aria-label={`Add ${prod.name} to cart`}
                          >
                            <ShoppingCart className="h-3.5 w-3.5" />
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            data-testid="ai-card-add-to-parts-list"
                            onClick={() => {
                              addPartsItem({
                                productId: prod.id,
                                slug: prod.slug,
                                name: prod.name,
                                sku: prod.sku,
                                category: prod.categories?.name ?? null,
                                imageUrl: prod.product_images?.[0]?.url ?? null,
                                specSummary: prod.short_description || null,
                              });
                              toast("Added to your parts list", {
                                description: prod.name,
                                type: "success",
                              });
                            }}
                            aria-label={`Add ${prod.name} to my parts list`}
                            title="Add to my parts list"
                          >
                            <ListPlus className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    ))}
                    {msg.products.length >= 2 && (
                      <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ai/30 bg-ai/10 px-3 py-2 text-xs">
                        <span className="font-medium text-ai">
                          {isShopLive
                            ? `AI Custom Kit (${msg.products.filter((p) => p.stock_qty > 0).length} in-stock parts)`
                            : `Suggested parts (${msg.products.length}) — Coming soon`}
                        </span>
                        <div className="flex items-center gap-2">
                          {isShopLive ? (
                            <>
                              <Link
                                href="/kits/build"
                                className="rounded-lg border border-border bg-surface px-2.5 py-1 font-medium text-text hover:border-primary"
                              >
                                Customize
                              </Link>
                              <Button
                                type="button"
                                size="sm"
                                variant="ai"
                                onClick={() => {
                                  const inStock = msg.products!.filter((p) => p.stock_qty > 0);
                                  if (inStock.length === 0) {
                                    toast("No in-stock items to add", { type: "warning" });
                                    return;
                                  }
                                  addKit({
                                    kitId: `ai-custom-${msg.id}`,
                                    kitName: "AI Custom Kit",
                                    discountPercent: 0,
                                    requiredProductIds: inStock.map((p) => p.id),
                                    items: inStock.map((p) => ({
                                      productId: p.id,
                                      slug: p.slug,
                                      name: p.name,
                                      sku: p.sku,
                                      pricePaise: p.price_paise,
                                      mrpPaise: p.mrp_paise,
                                      gstRate: Number(p.gst_rate ?? 18),
                                      imageUrl: p.product_images?.[0]?.url ?? null,
                                      stockQty: p.stock_qty,
                                      quantity: 1,
                                      kitIsRequired: true,
                                    })),
                                  });
                                  toast(`Added ${inStock.length} parts as AI Custom Kit`, {
                                    type: "success",
                                  });
                                  setDrawerOpen(true);
                                }}
                              >
                                <ShoppingCart className="h-3.5 w-3.5" />
                                Add All to Cart
                              </Button>
                            </>
                          ) : (
                            <>
                              <NotifyMeButton
                                productIds={msg.products.map((p) => p.id)}
                                source="ai-chat"
                                label="Notify me"
                                className="rounded-lg border border-border bg-surface px-2.5 py-1 font-medium text-text hover:border-primary"
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="ai"
                                data-testid="ai-add-all-parts-list"
                                onClick={() => {
                                  for (const p of msg.products!) {
                                    addPartsItem({
                                      productId: p.id,
                                      slug: p.slug,
                                      name: p.name,
                                      sku: p.sku,
                                      category: p.categories?.name ?? null,
                                      imageUrl: p.product_images?.[0]?.url ?? null,
                                      specSummary: p.short_description || null,
                                    });
                                  }
                                  toast(`Added ${msg.products!.length} parts to your parts list`, {
                                    type: "success",
                                  });
                                }}
                              >
                                <ListPlus className="h-3.5 w-3.5" />
                                Add all to my parts list
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>

        {/* Inline sign-up prompt when guest limit is reached */}
        {guestGateReached && (
          <div className="mx-3 mb-2 rounded-2xl border border-ai/30 bg-ai/10 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-ai" />
              <div className="space-y-1">
                <p className="font-heading text-sm font-semibold text-text">
                  Create a free account to keep building
                </p>
                <p className="text-xs leading-relaxed text-muted">
                  Your conversation and ideas will be saved, and you can pick up right where you left off.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-7">
              <Link href={signUpHref}>
                <Button type="button" variant="primary" size="sm">
                  Sign up free
                </Button>
              </Link>
              <Link href={signInHref}>
                <Button type="button" variant="secondary" size="sm">
                  Sign in
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex shrink-0 items-center gap-2 border-t border-border p-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about wiring, BOMs, code, or compatibility..."
            maxLength={2000}
            disabled={streaming || guestGateReached}
            className="h-10 flex-1 rounded-xl border border-border bg-bg px-3.5 text-sm text-text placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ai disabled:opacity-60"
          />
          {streaming ? (
            <Button
              type="button"
              variant="outline"
              data-testid="ai-stop-btn"
              data-feature-id="ask-iu.stop"
              onClick={stopStreaming}
            >
              Stop
            </Button>
          ) : (
            <Button
              type="submit"
              variant="ai"
              data-testid="ai-send-btn"
              data-feature-id="ask-iu.send"
              disabled={guestGateReached || !input.trim()}
            >
              <Send className="h-4 w-4" />
              Send
            </Button>
          )}
        </form>
      </div>

      <SignupGateModal
        open={signupModalOpen}
        onClose={() => setSignupModalOpen(false)}
        signUpHref={signUpHref}
        signInHref={signInHref}
      />
    </div>
  );
}
