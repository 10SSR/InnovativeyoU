import "server-only";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

const intentSchema = z.object({
  isIntentQuery: z.boolean(),
  keywords: z.array(z.string()).max(6),
  categorySlug: z.string().nullable().optional(),
  suggestion: z.string().nullable().optional(),
});

export type SearchIntent = z.infer<typeof intentSchema>;

const intentCache = new Map<string, { value: SearchIntent; expiresAt: number }>();

export function looksLikeIntentQuery(q: string): boolean {
  const words = q.trim().toLowerCase().split(/\s+/);
  if (words.length >= 4) return true;
  return /\b(for|to|with|detect|measure|build|make|control|power|small|best)\b/i.test(q);
}

export async function interpretSearchIntent(query: string): Promise<SearchIntent | null> {
  const normalized = query.trim().toLowerCase();
  if (!normalized || !looksLikeIntentQuery(normalized)) return null;

  const cached = intentCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!apiKey || !model) {
    return null;
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: `You are a search query interpreter for an Indian electronics/robotics components store (InnovativeyoU).
Valid category slugs: microcontrollers, sensors, motors, motor-drivers, batteries-power, wires-connectors, drone-parts, communication, robotics-mechanical, pcb-prototyping, tools-soldering.

User query: "${normalized.slice(0, 200)}"

Return ONLY valid JSON matching:
{
  "isIntentQuery": boolean,
  "keywords": string[] (2 to 5 short hardware search keywords like "bo motor", "n20", "hc-sr04", "mq-2", "esp32"),
  "categorySlug": string | null,
  "suggestion": string | null (short 1-sentence helpful tip)
}`,
      config: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });

    const text = response.text;
    if (!text) return null;
    const parsed = intentSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return null;

    intentCache.set(normalized, {
      value: parsed.data,
      expiresAt: Date.now() + 1000 * 60 * 30,
    });
    return parsed.data;
  } catch (err) {
    console.error("Search intent fallback:", err instanceof Error ? err.message : err);
    return null;
  }
}
