import { NextResponse } from "next/server";
import { z } from "zod";
import { GoogleGenAI } from "@google/genai";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import {
  classifyCommandLocal,
  validateCommandIntent,
} from "@/lib/workspace/command-intent";

const reqSchema = z.object({
  text: z.string().min(1).max(1000),
  activeProjectId: z.string().nullable().optional(),
});

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = reqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid command" }, { status: 400 });
  }

  const local = classifyCommandLocal(parsed.data.text, parsed.data.activeProjectId);
  if (local.confident || !process.env.GEMINI_API_KEY) {
    return NextResponse.json({ intent: local.resolved });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Classify this workspace command into one JSON intent from the allow-list ONLY:
- {"intent":"open_module","module":"design_checks|wiring|studio3d|code|simulator|components|debug|tests|lifecycle","preview":"Open ..."}
- {"intent":"new_project","title":"optional","preview":"New project"}
- {"intent":"add_note","text":"...","preview":"Add note"}
- {"intent":"run_design_check","preview":"Open Design Checks"}
- {"intent":"show_bom","preview":"Open BOM & Parts"}
- {"intent":"ask_ai","text":"...","preview":"Ask IU Core"}
Never return any destructive or system intent. If unsure, return ask_ai.
Command: ${parsed.data.text}`,
      config: { responseMimeType: "application/json" },
    });
    const raw = JSON.parse(response.text ?? "{}") as unknown;
    const validated = validateCommandIntent(raw, parsed.data.text);
    return NextResponse.json({ intent: validated });
  } catch {
    return NextResponse.json({ intent: local.resolved });
  }
}
