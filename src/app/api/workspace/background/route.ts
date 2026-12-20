import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminStorage } from "@/lib/firebase/admin";
import {
  detectImageMimeByBytes,
  MAX_BACKGROUND_BYTES,
} from "@/lib/workspace/customizer/image-validation";

const EXT_BY_MIME = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "Missing image file" }, { status: 400 });
  }

  if (file.size > MAX_BACKGROUND_BYTES) {
    return NextResponse.json(
      { error: "Image exceeds 5 MB limit" },
      { status: 400 }
    );
  }

  const arrayBuf = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuf);
  const detectedMime = detectImageMimeByBytes(bytes);

  if (!detectedMime) {
    return NextResponse.json(
      { error: "Unsupported or invalid image file. Only genuine JPG, PNG, or WebP files are allowed." },
      { status: 400 }
    );
  }

  const ext = EXT_BY_MIME[detectedMime];
  const storagePath = `workspace-backgrounds/${user.id}/${Date.now()}.${ext}`;
  const bucket = getAdminStorage().bucket();
  const fileRef = bucket.file(storagePath);

  await fileRef.save(Buffer.from(bytes), {
    contentType: detectedMime,
    metadata: {
      cacheControl: "private, max-age=3600",
      metadata: { ownerUid: user.id },
    },
  });

  const [signedUrl] = await fileRef.getSignedUrl({
    action: "read",
    expires: Date.now() + 7 * 24 * 60 * 60 * 1000,
  });

  return NextResponse.json({
    storagePath,
    url: signedUrl,
    mimeType: detectedMime,
  });
}

export async function DELETE(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const storagePath = typeof body?.storagePath === "string" ? body.storagePath : "";
  const expectedPrefix = `workspace-backgrounds/${user.id}/`;

  if (!storagePath.startsWith(expectedPrefix)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const bucket = getAdminStorage().bucket();
  await bucket.file(storagePath).delete({ ignoreNotFound: true });
  return NextResponse.json({ deleted: true });
}
