import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { sanitizeSearchQuery } from "@/lib/search/config";

const nlFilterSchema = z.object({
  categorySlug: z.string().nullable().optional(),
  maxPricePaise: z.number().int().positive().nullable().optional(),
  compatibleWith: z.string().nullable().optional(),
  sizeClasses: z.array(z.string()).optional().default([]),
  noSolderingOnly: z.boolean().optional().default(false),
  beginnerFriendlyOnly: z.boolean().optional().default(false),
  keywords: z.array(z.string()).optional().default([]),
});

function deterministicFallback(q: string) {
  const lower = q.toLowerCase();
  const priceMatch = lower.match(/(?:under|below|less\s+than|<)\s*₹?\s*(\d+)/i);
  const maxPricePaise = priceMatch ? Number(priceMatch[1]) * 100 : null;

  let compatibleWith: string | null = null;
  if (lower.includes("esp32")) compatibleWith = "esp32";
  else if (lower.includes("arduino uno") || lower.includes("uno")) compatibleWith = "arduino-uno";
  else if (lower.includes("pico")) compatibleWith = "pico-w";

  let categorySlug: string | null = null;
  if (lower.includes("sensor") || lower.includes("temperature")) categorySlug = "sensors";
  else if (lower.includes("motor")) categorySlug = "motors";
  else if (lower.includes("drone")) categorySlug = "drone-parts";
  else if (lower.includes("battery") || lower.includes("lipo")) categorySlug = "batteries-power";

  const sizeClasses: string[] = [];
  if (lower.includes("micro")) sizeClasses.push("micro");
  if (lower.includes("small")) sizeClasses.push("small");
  if (lower.includes("medium")) sizeClasses.push("medium");
  if (lower.includes("large")) sizeClasses.push("large");

  return {
    categorySlug,
    maxPricePaise,
    compatibleWith,
    sizeClasses,
    noSolderingOnly: /no\s*solder|solderless/i.test(lower),
    beginnerFriendlyOnly: /beginner|starter|kids/i.test(lower),
    keywords: [],
  };
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!(await checkRateLimit(`nl-filter:${ip}`, 30, 60))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = (await request.json().catch(() => ({}))) as { prompt?: string };
  const prompt = sanitizeSearchQuery(typeof body.prompt === "string" ? body.prompt : "");
  if (!prompt) {
    return NextResponse.json({ error: "Prompt required" }, { status: 400 });
  }

  const fallback = deterministicFallback(prompt);
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!apiKey || !model) {
    return NextResponse.json({ filters: fallback, source: "fallback" });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model,
      contents: `Convert this electronics store filter request into structured JSON:
"${prompt}"
Valid categorySlug: microcontrollers, sensors, motors, motor-drivers, batteries-power, wires-connectors, drone-parts, communication, robotics-mechanical, pcb-prototyping, tools-soldering, or null.
Valid compatibleWith: arduino-uno, esp32, pico-w, arduino-nano, esp8266, or null.
Valid sizeClasses: micro, small, medium, large.
Return ONLY JSON:
{
  "categorySlug": string | null,
  "maxPricePaise": number | null (INR * 100),
  "compatibleWith": string | null,
  "sizeClasses": string[],
  "noSolderingOnly": boolean,
  "beginnerFriendlyOnly": boolean,
  "keywords": string[]
}`,
      config: { responseMimeType: "application/json", temperature: 0.1 },
    });
    if (res.text) {
      const parsed = nlFilterSchema.safeParse(JSON.parse(res.text));
      if (parsed.success) {
        return NextResponse.json({ filters: parsed.data, source: "gemini" });
      }
    }
  } catch {
    // fall back deterministically
  }

  return NextResponse.json({ filters: fallback, source: "fallback" });
}
