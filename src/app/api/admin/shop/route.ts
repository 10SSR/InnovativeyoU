import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { getEffectiveShopMode, invalidateShopModeCache } from "@/lib/shop-mode.server";
import { getShopMode } from "@/lib/shop-mode";

const updateSchema = z.object({
  mode: z.enum(["coming_soon", "live"]),
});

export async function GET() {
  const adminUser = await requireAdminUser();
  if (!adminUser) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const mode = await getEffectiveShopMode();
  const envMode = getShopMode();

  let updatedAt: string | null = null;
  let updatedBy: string | null = null;
  let hasOverride = false;

  try {
    const db = getAdminDb();
    const snap = await db.collection("siteConfig").doc("shop").get();
    if (snap.exists) {
      const data = snap.data();
      hasOverride = typeof data?.mode === "string";
      updatedAt = typeof data?.updatedAt === "string" ? data.updatedAt : null;
      updatedBy = typeof data?.updatedBy === "string" ? data.updatedBy : null;
    }
  } catch {
    // Firestore optional in test/local fallback
  }

  return NextResponse.json({
    mode,
    envMode,
    hasOverride,
    updatedAt,
    updatedBy,
  });
}

export async function PATCH(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid shop mode" }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const db = getAdminDb();
  await db.collection("siteConfig").doc("shop").set(
    {
      mode: parsed.data.mode,
      updatedAt: nowIso,
      updatedBy: adminUser.user.email ?? adminUser.user.id,
    },
    { merge: true }
  );

  invalidateShopModeCache();

  await db.collection("audit_log").add({
    actor_id: adminUser.user.id,
    action: "update_shop_mode",
    entity: "siteConfig",
    entity_id: "shop",
    diff: { mode: parsed.data.mode },
    created_at: nowIso,
  });

  return NextResponse.json({
    mode: parsed.data.mode,
    updatedAt: nowIso,
    updatedBy: adminUser.user.email ?? adminUser.user.id,
  });
}
