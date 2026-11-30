"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import { AssistantPanel } from "./assistant-panel";

export function FloatingAssistant() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  if (pathname === "/assistant") return null;

  return (
    <>
      {open && (
        <div className="fixed bottom-20 right-4 z-40 w-[92vw] max-w-lg shadow-2xl">
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI Assistant"
              className="absolute right-12 top-3 z-10 rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-text"
            >
              <X className="h-4 w-4" />
            </button>
            <AssistantPanel compact />
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Toggle Ask InnovativeyoU AI"
        className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-ai px-4 py-3 text-sm font-semibold text-ai-fg shadow-lg glow-ai hover:brightness-110 transition-all cursor-pointer"
      >
        <Sparkles className="h-4 w-4" />
        <span className="hidden sm:inline">Ask AI</span>
      </button>
    </>
  );
}
