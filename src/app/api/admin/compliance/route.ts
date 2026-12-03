import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { evaluateKitCompliance } from "@/lib/kits/compliance";
import { recomputeAndSaveKit } from "@/lib/kits/recompute";
import type { Kit, KitItem, Product } from "@/types/domain";

const reviewActionSchema = z.object({
  kitId: z.string().min(1),
  action: z.enum(["approve", "reject"]),
  notes: z.string().max(1000).optional(),
  toyBisLicence: z.string().optional(),
  toyDecisionNote: z.string().optional(),
  solarBisNumber: z.string().optional(),
  solarScopeNotes: z.string().optional(),
  wirelessEtaNumber: z.string().optional(),
  wirelessDeclaration: z.string().optional(),
});

export async function GET() {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = getAdminDb();
  const [kitSnap, prodSnap] = await Promise.all([
    db.collection("kits").get(),
    db.collection("products").get(),
  ]);

  const prodById = new Map<string, Product>(
    prodSnap.docs.map((d) => [d.id, { ...(d.data() as Product), id: d.id }])
  );

  const queue = kitSnap.docs.map((d) => {
    const raw = d.data() as Kit & { items?: Omit<KitItem, "products">[] };
    const kitItems = raw.items ?? raw.kit_items ?? [];
    const products = kitItems
      .map((ki) => prodById.get(ki.product_id))
      .filter((p): p is Product => Boolean(p));
    const evaluation = evaluateKitCompliance(raw, products);
    return {
      id: d.id,
      name: raw.name,
      slug: raw.slug,
      projectType: raw.projectType,
      status: raw.status ?? "draft",
      complianceStatus: evaluation.complianceStatus,
      flags: evaluation.flags,
      blockingReasons: evaluation.blockingReasons,
      canPublish: evaluation.canPublish,
      ipCheck: raw.ipCheck ?? { passed: true, violations: [] },
    };
  });

  return NextResponse.json({
    queue: queue.filter((q) => !q.canPublish || q.complianceStatus !== "cleared" || !q.ipCheck.passed),
    allCount: queue.length,
  });
}

export async function POST(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = reviewActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid compliance review payload" },
      { status: 400 }
    );
  }

  const { kitId, action, notes, toyBisLicence, toyDecisionNote, solarBisNumber, solarScopeNotes, wirelessEtaNumber, wirelessDeclaration } =
    parsed.data;

  const db = getAdminDb();
  const ref = db.collection("kits").doc(kitId);
  const snap = await ref.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Kit not found" }, { status: 404 });
  }

  const existing = snap.data() as Kit;
  const nowIso = new Date().toISOString();
  const update: Record<string, unknown> = {
    complianceStatus: action === "approve" ? "cleared" : "rejected",
    updatedAt: nowIso,
  };

  if (action === "approve") {
    if (existing.isToyRisk || (existing.intendedAgeMin ?? 14) < 14) {
      update.toyRiskCleared = true;
      if (toyBisLicence) update.toyBisLicence = toyBisLicence;
      if (toyDecisionNote) update.toyDecisionNote = toyDecisionNote;
    }
    if (existing.projectType === "solar" || existing.solarCompliance) {
      update.solarCompliance = {
        ...(existing.solarCompliance ?? {}),
        bisRegistrationNumber: solarBisNumber ?? existing.solarCompliance?.bisRegistrationNumber ?? null,
        scopeConfirmedBy: adminUser.user.email ?? adminUser.user.id,
        scopeNotes: solarScopeNotes ?? notes ?? existing.solarCompliance?.scopeNotes ?? "Reviewed by admin",
        status: "cleared",
      };
    }
    if (existing.wirelessCompliance || (existing.connectivity ?? []).length > 0) {
      update.wirelessCompliance = {
        ...(existing.wirelessCompliance ?? { hasRadio: true, bands: existing.connectivity ?? [] }),
        etaNumber: wirelessEtaNumber ?? existing.wirelessCompliance?.etaNumber ?? null,
        supplierDeclaration: wirelessDeclaration ?? notes ?? existing.wirelessCompliance?.supplierDeclaration ?? "Reviewed by admin",
        reviewedBy: adminUser.user.email ?? adminUser.user.id,
        status: "cleared",
      };
    }
  } else {
    update.status = "draft";
    update.is_active = false;
  }

  await ref.update(update);
  await recomputeAndSaveKit(kitId);

  await db.collection("audit_log").add({
    actor_id: adminUser.user.id,
    action: `compliance_${action}`,
    entity: "kits",
    entity_id: kitId,
    notes: notes ?? null,
    created_at: nowIso,
  });

  return NextResponse.json({ ok: true });
}
