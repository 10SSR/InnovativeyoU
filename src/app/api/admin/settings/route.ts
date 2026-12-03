import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { invalidateSearchIndexCache } from "@/lib/search/index-builder";

const configSchema = z.object({
  key: z.string().min(1).max(80),
  value: z.record(z.string(), z.unknown()),
});

export async function GET() {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = getAdminDb();
  const snap = await db.collection("site_config").get();
  return NextResponse.json({
    config: snap.docs.map((d) => ({ key: d.id, value: d.data() })),
  });
}

export async function PATCH(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = configSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid config" }, { status: 400 });

  const db = getAdminDb();
  const nowIso = new Date().toISOString();
  await db.collection("site_config").doc(parsed.data.key).set(parsed.data.value);
  invalidateSearchIndexCache();

  await db.collection("audit_log").add({
    actor_id: adminUser.user.id,
    action: "update_config",
    entity: "site_config",
    entity_id: parsed.data.key,
    diff: parsed.data.value,
    created_at: nowIso,
  });

  return NextResponse.json({ config: { key: parsed.data.key, value: parsed.data.value } });
}
