import { Send } from "lucide-react";

export default function MessagesComingSoonPage() {
  return (
    <div className="mx-auto max-w-lg py-8">
      <div className="iyu-comm-card flex flex-col items-center gap-3 p-10 text-center">
        <Send className="h-10 w-10 text-muted" aria-hidden="true" />
        <h1 className="font-heading text-xl font-bold text-text">Direct Messages</h1>
        <p className="text-sm text-muted">
          Realtime direct messages, group chats, and message requests arrive in Phase 2. Minor
          accounts will automatically be limited to mutual followers only.
        </p>
      </div>
    </div>
  );
}
