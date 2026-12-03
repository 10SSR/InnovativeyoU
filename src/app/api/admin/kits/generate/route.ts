import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  generateDraftKitWithAI,
  generateKitInputSchema,
  type GeneratedDraftKit,
} from "@/lib/ai/kit-generator";

export async function POST(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = generateKitInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid generation parameters" },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  const tiers = parsed.data.generateAllTiers
    ? (["basic", "standard", "pro"] as const)
    : ([parsed.data.performanceTier] as const);

  const drafts: GeneratedDraftKit[] = [];
  for (const tier of tiers) {
    const draft = await generateDraftKitWithAI(parsed.data, tier);
    await db.collection("kits").doc(draft.id).set(draft);
    drafts.push(draft);
  }

  await db.collection("audit_log").add({
    actor_id: adminUser.user.id,
    action: "ai_generate_kit_drafts",
    entity: "kits",
    entity_id: drafts.map((d) => d.id).join(","),
    created_at: new Date().toISOString(),
  });

  return NextResponse.json({ drafts }, { status: 201 });
}
