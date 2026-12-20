import { NextResponse } from "next/server";
import { z } from "zod";
import { GoogleGenAI } from "@google/genai";
import { getCurrentUserAndProfile } from "@/lib/security/auth";

const codeAiSchema = z.object({
  action: z.enum(["explain", "review", "generate_from_wiring", "fix_error", "convert"]),
  code: z.string().max(64000).default(""),
  language: z.enum(["cpp", "python", "javascript"]).default("cpp"),
  targetLanguage: z.enum(["cpp", "python"]).optional(),
  errorText: z.string().max(4000).optional(),
  wiringSummary: z.string().max(8000).optional(),
});

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = codeAiSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not configured on the server." },
      { status: 503 }
    );
  }

  const { action, code, language, targetLanguage, errorText, wiringSummary } = parsed.data;
  const promptMap: Record<typeof action, string> = {
    explain: `Explain this ${language} embedded code concisely line-by-line:\n\n${code}`,
    review: `Review this ${language} embedded code for hardware/pin/timing bugs and suggest fixes:\n\n${code}`,
    generate_from_wiring: `Generate clean ${language} firmware matching these exact pin connections:\n${wiringSummary || "No wiring specified"}\nReturn JSON {"explanation": string, "proposedCode": string}.`,
    fix_error: `Fix this compiler error in the ${language} code:\nError: ${errorText || ""}\nCode:\n${code}\nReturn JSON {"explanation": string, "proposedCode": string}.`,
    convert: `Convert this ${language} code to ${targetLanguage || "python"}:\n\n${code}\nReturn JSON {"explanation": string, "proposedCode": string}.`,
  };

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: promptMap[action],
      config:
        action === "generate_from_wiring" || action === "fix_error" || action === "convert"
          ? { responseMimeType: "application/json" }
          : undefined,
    });

    const raw = response.text ?? "";
    if (action === "generate_from_wiring" || action === "fix_error" || action === "convert") {
      try {
        const json = JSON.parse(raw) as { explanation?: string; proposedCode?: string };
        return NextResponse.json({
          explanation: json.explanation ?? "Proposed code ready for review.",
          proposedCode: json.proposedCode ?? null,
        });
      } catch {
        return NextResponse.json({ explanation: raw, proposedCode: null });
      }
    }

    return NextResponse.json({ explanation: raw, proposedCode: null });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI request failed" },
      { status: 500 }
    );
  }
}
