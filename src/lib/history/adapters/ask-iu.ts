import type { HistoryAdapter } from "@/lib/history/types";

export interface AskIuChatRefPayload {
  conversationId: string;
  title: string;
  messageCount: number;
}

/**
 * Ask IU adapter — reuses existing `ai_conversations` storage directly.
 * Never creates a second copy of messages inside `users/{uid}/history`.
 */
export const askIuAdapter: HistoryAdapter<AskIuChatRefPayload, AskIuChatRefPayload> = {
  tool: "ask-iu",
  label: "Ask IU Chats",
  shortLabel: "Ask IU",
  icon: "sparkles",
  route: "/ai",
  schemaVersion: 1,
  externalSource: true,
  getItemRoute: (item) => `/ai?conversationId=${encodeURIComponent(item.id)}`,
  makeTitle: (s) => s.title || "New hardware chat",
  makeSummary: (s) => `${s.messageCount} message${s.messageCount === 1 ? "" : "s"}`,
  makeThumbnail: () => null,
  serialize: (s) => s,
  restore: (p) => p,
  migrate: (old) => {
    const o = (old ?? {}) as Partial<AskIuChatRefPayload>;
    return {
      conversationId: String(o.conversationId ?? ""),
      title: String(o.title ?? "Untitled chat"),
      messageCount: Number(o.messageCount ?? 0),
    };
  },
};
