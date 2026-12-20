import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, getAdminStorage, isFirebaseAdminConfigured } from "@/lib/firebase/admin";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in to download guides." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Storage not configured" }, { status: 503 });
  }

  const { id } = await params;
  const db = getAdminDb();
  const docRef = db.collection("users").doc(user.id).collection("guides").doc(id);
  const snap = await docRef.get();

  if (!snap.exists) {
    return NextResponse.json({ error: "Guide not found" }, { status: 404 });
  }

  const data = snap.data()!;
  const storagePath = String(data.storagePath ?? `guides/${user.id}/${id}.pdf`);
  if (!storagePath.startsWith(`guides/${user.id}/`)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const bucket = getAdminStorage().bucket();
  const fileRef = bucket.file(storagePath);
  const mode = new URL(request.url).searchParams.get("mode");
  const safeTitle = String(data.title ?? id)
    .replace(/[^a-zA-Z0-9._ -]/g, "")
    .trim()
    .slice(0, 64) || id;

  if (mode === "download" || mode === "inline") {
    const [bytes] = await fileRef.download();
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${mode === "inline" ? "inline" : "attachment"}; filename="${safeTitle}.pdf"`,
        "Cache-Control": "private, max-age=300",
      },
    });
  }

  const [url] = await fileRef.getSignedUrl({
    action: "read",
    expires: Date.now() + 15 * 60 * 1000,
    responseDisposition: `attachment; filename="${safeTitle}.pdf"`,
  });

  return NextResponse.json({ url, title: data.title ?? "Guide" });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Storage not configured" }, { status: 503 });
  }

  const { id } = await params;
  const db = getAdminDb();
  const docRef = db.collection("users").doc(user.id).collection("guides").doc(id);
  const snap = await docRef.get();

  if (!snap.exists) {
    return NextResponse.json({ error: "Guide not found" }, { status: 404 });
  }

  const storagePath = String(snap.data()?.storagePath ?? `guides/${user.id}/${id}.pdf`);
  if (!storagePath.startsWith(`guides/${user.id}/`)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await getAdminStorage().bucket().file(storagePath).delete({ ignoreNotFound: true });
  await docRef.delete();

  return NextResponse.json({ ok: true });
}
