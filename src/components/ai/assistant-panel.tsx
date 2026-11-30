"use client";

import { useState, useRef, useEffect } from "react";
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
} from "lucide-react";
import type { Product } from "@/types/domain";
import { formatINR } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCartStore } from "@/stores/cart-store";
import { toast } from "@/components/ui/toast";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  products?: Product[];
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
  productSlug,
  projectId,
  compact = false,
}: {
  initialPrompt?: string;
  productSlug?: string;
  projectId?: string;
  compact?: boolean;
}) {
  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState(initialPrompt);
  const [streaming, setStreaming] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [quota, setQuota] = useState<{ remaining: number; limit: number; tier: string } | null>(
    null
  );
  const endRef = useRef<HTMLDivElement>(null);
  const msgCounter = useRef(0);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || streaming) return;

    const seq = ++msgCounter.current;
    const userMsg: ChatMessage = {
      id: `u-${seq}`,
      role: "user",
      content: text,
    };
    const assistantId = `a-${seq}`;
    const history = messages.map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantId, role: "assistant", content: "" },
    ]);
    setInput("");
    setStreaming(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history,
          conversationId,
          projectId: projectId ?? null,
          productSlug: productSlug ?? null,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "AI request failed" }));
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: `**Error:** ${err.error}` } : m
          )
        );
        if (err.quota) setQuota(err.quota);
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
            quota?: { remaining: number; limit: number; tier: string };
            conversationId?: string;
            error?: string;
          };

          if (event.type === "quota" && event.quota) {
            setQuota(event.quota);
          } else if (event.type === "text" && event.content) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + event.content } : m
              )
            );
          } else if (event.type === "products" && event.items) {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, products: event.items } : m))
            );
          } else if (event.type === "conversation" && event.conversationId) {
            setConversationId(event.conversationId);
          } else if (event.type === "error" && event.error) {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: event.error! } : m))
            );
          }
        }
      }
    } catch {
      toast("Connection error", { type: "error" });
    } finally {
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

  const starters = [
    "Build an obstacle-avoiding robot with ESP32 under ₹2,000",
    "Can I connect HC-SR04 directly to ESP32? Show wiring table",
    "Write Arduino code for L298N + 2 DC motors with safety checks",
  ];

  return (
    <div
      className={`flex flex-col rounded-2xl border border-border bg-surface ${
        compact ? "h-[520px]" : "h-[72vh] min-h-[540px]"
      }`}
    >
      {/* Top bar */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-ai/15 text-ai">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p className="font-heading text-sm font-semibold">Ask InnovativeyoU AI</p>
            <p className="text-[11px] text-muted">
              Grounded in real catalogue &amp; compatibility rules
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {quota && (
            <Badge variant="ai">
              {quota.remaining}/{quota.limit} left ({quota.tier})
            </Badge>
          )}
          {messages.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                setMessages([]);
                setConversationId(null);
              }}
              title="Clear conversation"
              aria-label="Clear conversation"
            >
              <Trash2 className="h-4 w-4 text-muted" />
            </Button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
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
                  <div className="prose prose-sm dark:prose-invert max-w-none space-y-2 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-border [&_th]:bg-surface-2 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:text-xs [&_td]:border [&_td]:border-border [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:text-xs">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        code: ({ className, children }) => (
                          <CodeBlock className={className}>{children}</CodeBlock>
                        ),
                      }}
                    >
                      {msg.content || (streaming ? "Thinking & checking catalogue..." : "")}
                    </ReactMarkdown>
                  </div>
                )}

                {msg.role === "assistant" && msg.content && !streaming && (
                  <div className="mt-3 flex justify-end border-t border-border/60 pt-2">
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
                            <span className="font-mono text-text">
                              {formatINR(prod.price_paise)}
                            </span>
                            <span>&bull;</span>
                            <span>{prod.stock_qty > 0 ? "In Stock" : "Out of Stock"}</span>
                          </div>
                        </div>
                      </div>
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
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex items-center gap-2 border-t border-border p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about wiring, BOMs, code, or compatibility..."
          maxLength={2000}
          disabled={streaming}
          className="h-10 flex-1 rounded-xl border border-border bg-bg px-3.5 text-sm text-text placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ai"
        />
        <Button type="submit" variant="ai" disabled={streaming || !input.trim()}>
          <Send className="h-4 w-4" />
          {streaming ? "..." : "Send"}
        </Button>
      </form>
    </div>
  );
}
