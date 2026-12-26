import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, getAdminStorage, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { renderGuidePdf } from "@/lib/guides/pdf-renderer";
import type { Guide } from "@/lib/guides/schema";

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
  const storagePath = data.storagePath ? String(data.storagePath) : null;
  if (storagePath && !storagePath.startsWith(`guides/${user.id}/`)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const mode = new URL(request.url).searchParams.get("mode");
  const safeTitle = String(data.title ?? id)
    .replace(/[^a-zA-Z0-9._ -]/g, "")
    .trim()
    .slice(0, 64) || id;

  const renderFallbackFromFirestore = async () => {
    if (!data.guideData) {
      return NextResponse.json({ error: "Guide file unavailable" }, { status: 404 });
    }
    const pdfBytes = await renderGuidePdf(data.guideData as Guide, {
      guideId: id,
      warnings: Array.isArray(data.warnings) ? (data.warnings as string[]) : [],
      cataloguePricing: new Map(),
    });
    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${mode === "inline" ? "inline" : "attachment"}; filename="${safeTitle}.pdf"`,
        "Cache-Control": "private, max-age=300",
      },
    });
  };

  if (mode === "download" || mode === "inline") {
    if (storagePath) {
      try {
        const bucket = getAdminStorage().bucket();
        const [bytes] = await bucket.file(storagePath).download();
        return new NextResponse(new Uint8Array(bytes), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `${mode === "inline" ? "inline" : "attachment"}; filename="${safeTitle}.pdf"`,
            "Cache-Control": "private, max-age=300",
          },
        });
      } catch {
        return renderFallbackFromFirestore();
      }
    }
    return renderFallbackFromFirestore();
  }

  if (storagePath) {
    try {
      const [url] = await getAdminStorage()
        .bucket()
        .file(storagePath)
        .getSignedUrl({
          action: "read",
          expires: Date.now() + 15 * 60 * 1000,
          responseDisposition: `attachment; filename="${safeTitle}.pdf"`,
        });
      return NextResponse.json({ url, title: data.title ?? "Guide" });
    } catch {
      return NextResponse.json({
        url: `/api/guides/${id}/download?mode=download`,
        title: data.title ?? "Guide",
      });
    }
  }

  return NextResponse.json({
    url: `/api/guides/${id}/download?mode=download`,
    title: data.title ?? "Guide",
  });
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
