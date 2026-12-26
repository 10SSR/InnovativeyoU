import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { appendStudioVersion, getStudioProjectWithVersions } from "@/lib/studio/storage";
import { attachVerifiedSkusToSpec } from "@/lib/studio/catalogue-lookup";

const patchSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  duplicateVersion: z.number().int().min(1).optional(),
  thumbnailDataUrl: z.string().max(1_500_000).optional(),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  const { id } = await params;
  const data = await getStudioProjectWithVersions(id, user.id);
  if (!data) {
    return NextResponse.json({ error: "Studio project not found" }, { status: 404 });
  }

  const latestSpec = data.versions[0]?.spec;
  const enriched = latestSpec
    ? await attachVerifiedSkusToSpec(latestSpec)
    : { spec: null, catalogueByKey: {} };

  return NextResponse.json({
    ...data,
    catalogueByKey: enriched.catalogueByKey,
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const db = getAdminDb();
  const ref = db.collection("studioProjects").doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.ownerUid !== user.id) {
    return NextResponse.json({ error: "Studio project not found" }, { status: 404 });
  }

  if (parsed.data.duplicateVersion) {
    const vSnap = await ref.collection("versions").doc(String(parsed.data.duplicateVersion)).get();
    if (!vSnap.exists) {
      return NextResponse.json({ error: "Version not found" }, { status: 404 });
    }
    const vData = vSnap.data() as { spec: Parameters<typeof appendStudioVersion>[0]["spec"] };
    const created = await appendStudioVersion({
      projectId: id,
      ownerUid: user.id,
      spec: vData.spec,
      changeNote: `Restored from v${parsed.data.duplicateVersion}`,
      createdBy: "user",
    });
    return NextResponse.json({ version: created });
  }

  const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (parsed.data.title) updates.title = parsed.data.title;
  if (parsed.data.thumbnailDataUrl && parsed.data.thumbnailDataUrl.startsWith("data:image/")) {
    updates.thumbnailUrl = parsed.data.thumbnailDataUrl;
  }

  await ref.update(updates);
  return NextResponse.json({ ok: true, ...updates });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  const { id } = await params;
  const db = getAdminDb();
  const ref = db.collection("studioProjects").doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.ownerUid !== user.id) {
    return NextResponse.json({ error: "Studio project not found" }, { status: 404 });
  }

  const [vSnap, bSnap] = await Promise.all([
    ref.collection("versions").get(),
    ref.collection("builds").get(),
  ]);
  const batch = db.batch();
  for (const doc of vSnap.docs) batch.delete(doc.ref);
  for (const doc of bSnap.docs) batch.delete(doc.ref);
  batch.delete(ref);
  await batch.commit();

  return NextResponse.json({ ok: true });
}
