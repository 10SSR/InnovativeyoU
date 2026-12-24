import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { enforceCommunityRateLimit } from "@/lib/community/safety";
import type { CommunityQuestion } from "@/types/community";

export async function POST(
  request: Request,
  context: { params: Promise<{ qid: string }> }
) {
  const { qid } = await context.params;
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to ask IU for a draft answer." },
      { status: 401 }
    );
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503 });
  }

  const rate = await enforceCommunityRateLimit("ask_iu", user.id);
  if (!rate.allowed) {
    return NextResponse.json({ error: rate.message }, { status: 429 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  if (!apiKey) {
    return NextResponse.json(
      { error: "IU AI Assistant is currently unavailable." },
      { status: 503 }
    );
  }

  const db = getAdminDb();
  const qRef = db.collection("questions").doc(qid);
  const qSnap = await qRef.get();
  if (!qSnap.exists) {
    return NextResponse.json({ error: "Question not found." }, { status: 404 });
  }

  const question = qSnap.data() as CommunityQuestion;
  const tagsLine = (question.tags ?? []).length > 0 ? `Tags: ${question.tags.join(", ")}` : "";

  const prompt = [
    "You are IU, the engineering assistant for InnovativeyoU's Indian maker community.",
    "Draft a concise, practical, safety-first answer to this community Q&A question.",
    "Never invent fake product SKUs or fake prices. Warn clearly about mains voltage or LiPo battery safety when relevant.",
    "Format cleanly with short paragraphs or bullet points.",
    "",
    `Question Title: ${question.title}`,
    tagsLine,
    `Details: ${question.body}`,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: modelName,
      contents: prompt,
    });
    const draftText = response.text?.trim() ?? "";
    if (!draftText) {
      return NextResponse.json(
        { error: "IU could not generate a draft right now. Please try again." },
        { status: 502 }
      );
    }

    const now = new Date().toISOString();
    await qRef.update({
      iuAnswerDraft: draftText,
      iuAnswerDraftAt: now,
      updatedAt: now,
    });

    return NextResponse.json({
      iuAnswerDraft: draftText,
      iuAnswerDraftAt: now,
      label: "AI draft from IU. Check before you trust it.",
    });
  } catch {
    return NextResponse.json(
      { error: "Could not reach IU right now. Please try again later." },
      { status: 502 }
    );
  }
}
