import { Suspense } from "react";
import type { Metadata } from "next";
import { AssistantPanel } from "@/components/ai/assistant-panel";

export const metadata: Metadata = {
  title: "InnovativeyoU AI Assistant",
  description:
    "AI engineering co-pilot for BOMs, wiring diagrams, Arduino/ESP32 code, and safety checks.",
};

async function AiContent({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    prompt?: string;
    intent?: string;
    product?: string;
    projectId?: string;
    conversationId?: string;
  }>;
}) {
  const sp = await searchParams;
  const queryText = sp.q || sp.prompt;
  const initialPrompt = queryText
    ? queryText
    : sp.intent === "project-ideas"
      ? "Suggest 3 beginner-to-intermediate electronics or robotics project ideas I can build with real components in stock, including a parts list and wiring overview."
      : sp.product
        ? `Tell me about ${sp.product}, its wiring/power requirements, and compatible components.`
        : "";

  return (
    <AssistantPanel
      initialPrompt={initialPrompt}
      initialConversationId={sp.conversationId}
      productSlug={sp.product}
      projectId={sp.projectId}
    />
  );
}

export default function AiPage(props: {
  searchParams: Promise<{
    q?: string;
    prompt?: string;
    intent?: string;
    product?: string;
    projectId?: string;
    conversationId?: string;
  }>;
}) {
  return (
    <div data-theme="ai" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-4">
      <div>
        <h1 className="font-heading text-3xl font-bold">Ask InnovativeyoU AI</h1>
        <p className="text-sm text-muted">
          Plan builds, generate Arduino/ESP32 code, verify wiring tables, and add real parts to
          your cart.
        </p>
      </div>
      <Suspense fallback={<div className="h-[70vh] rounded-2xl bg-surface animate-pulse" />}>
        <AiContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
