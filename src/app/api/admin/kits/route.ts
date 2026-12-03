import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { invalidateSearchIndexCache } from "@/lib/search/index-builder";
import { slugify } from "@/lib/utils/format";
import { checkIpAndNaming } from "@/lib/kits/ip-guard";
import { getAdminIpBlocklist, recomputeAndSaveKit } from "@/lib/kits/recompute";

const kitItemSchema = z.object({
  id: z.string().min(1),
  product_id: z.string().min(1),
  quantity: z.number().int().min(1).max(20),
  role: z.string().default("extras"),
  is_optional: z.boolean().default(false),
  is_swappable: z.boolean().default(false),
  swap_group: z.string().nullable().default(null),
  notes: z.string().nullable().optional(),
});

const kitSchema = z.object({
  name: z.string().min(2).max(200),
  slug: z.string().optional(),
  description: z.string().min(2).max(3000),
  projectType: z.string().default("robot"),
  ageRange: z.string().default("12+"),
  difficulty: z.string().default("2/5"),
  level: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
  sizeClass: z.enum(["micro", "small", "medium", "large", "any"]).default("small"),
  performanceTier: z.enum(["basic", "standard", "pro"]).default("standard"),
  solderingRequired: z.boolean().default(false),
  discount_percent: z.number().min(0).max(50).default(10),
  status: z.enum(["draft", "published", "archived"]).default("draft"),
  familySlug: z.string().nullable().optional(),
  safetyNotes: z.string().nullable().optional(),
  tutorialUrl: z.string().nullable().optional(),
  guideContent: z.string().nullable().optional(),
  learningOutcomes: z.array(z.string()).optional().default([]),
  estimatedBuildTime: z.string().nullable().optional(),
  tags: z.array(z.string()).optional().default([]),
  items: z.array(kitItemSchema).default([]),
});

export async function GET() {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = getAdminDb();
  const snap = await db.collection("kits").get();
  const kits = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return NextResponse.json({ kits });
}

export async function POST(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = kitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid kit data" },
      { status: 400 }
    );
  }

  const extraIp = await getAdminIpBlocklist();
  const ipResult = checkIpAndNaming(
    {
      name: parsed.data.name,
      slug: parsed.data.slug,
      family: parsed.data.familySlug,
      description: parsed.data.description,
      tags: parsed.data.tags,
    },
    extraIp
  );
  if (!ipResult.passed) {
    return NextResponse.json(
      { error: `IP/Naming guard rejected kit: ${ipResult.violations.join("; ")}` },
      { status: 400 }
    );
  }

  const slug = parsed.data.slug?.trim() || slugify(parsed.data.name);
  const db = getAdminDb();
  const ref = db.collection("kits").doc(slug);
  const nowIso = new Date().toISOString();
  const kit = {
    id: ref.id,
    ...parsed.data,
    slug,
    is_active: parsed.data.status === "published",
    createdBy: "admin",
    image_url: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await ref.set(kit);
  await recomputeAndSaveKit(ref.id);
  const finalSnap = await ref.get();
  const finalKit = { id: finalSnap.id, ...finalSnap.data() };
  invalidateSearchIndexCache();

  await db.collection("audit_log").add({
    actor_id: adminUser.user.id,
    action: "create_kit",
    entity: "kits",
    entity_id: ref.id,
    created_at: nowIso,
  });

  return NextResponse.json({ kit: finalKit }, { status: 201 });
}

export async function PATCH(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const id = body?.id;
  if (!id || typeof id !== "string") {
    return NextResponse.json({ error: "Kit id required" }, { status: 400 });
  }

  const parsed = kitSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid kit update" }, { status: 400 });
  }

  const db = getAdminDb();
  const ref = db.collection("kits").doc(id);
  const existing = (await ref.get()).data();
  if (!existing) {
    return NextResponse.json({ error: "Kit not found" }, { status: 404 });
  }

  const extraIp = await getAdminIpBlocklist();
  const ipResult = checkIpAndNaming(
    {
      name: parsed.data.name ?? existing.name,
      slug: parsed.data.slug ?? existing.slug,
      family: parsed.data.familySlug ?? existing.familySlug,
      description: parsed.data.description ?? existing.description,
      tags: parsed.data.tags ?? existing.tags,
    },
    extraIp
  );
  if (!ipResult.passed) {
    return NextResponse.json(
      { error: `IP/Naming guard rejected update: ${ipResult.violations.join("; ")}` },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const updateData: Record<string, unknown> = {
    ...parsed.data,
    updatedAt: nowIso,
  };
  if (parsed.data.status) {
    updateData.is_active = parsed.data.status === "published";
  }

  await ref.update(updateData);
  await recomputeAndSaveKit(id);
  invalidateSearchIndexCache();
  const updated = (await ref.get()).data();

  await db.collection("audit_log").add({
    actor_id: adminUser.user.id,
    action: "update_kit",
    entity: "kits",
    entity_id: id,
    diff: parsed.data,
    created_at: nowIso,
  });

  return NextResponse.json({ kit: { id, ...updated } });
}

export async function DELETE(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const db = getAdminDb();
  await db.collection("kits").doc(id).delete();
  invalidateSearchIndexCache();
  return NextResponse.json({ deleted: true });
}
