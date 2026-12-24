import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminStorage, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { scanUpload, stripImageExif } from "@/lib/community/safety";
import { MAX_IMAGE_BYTES } from "@/lib/community/constants";

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in to upload media." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Storage is currently unavailable." }, { status: 503 });
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Please select a file to upload." }, { status: 400 });
  }

  const kind = file.type.startsWith("video/") ? "video" : "image";
  if (kind === "image" && file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "Image must be smaller than 8 MB." }, { status: 400 });
  }

  const arrayBuffer = await file.arrayBuffer();
  const rawBuffer = Buffer.from(arrayBuffer);

  const scan = await scanUpload({
    mimeType: file.type,
    sizeBytes: rawBuffer.length,
    kind,
    buffer: rawBuffer,
  });
  if (!scan.allowed) {
    return NextResponse.json({ error: scan.reason || "File rejected." }, { status: 400 });
  }

  // Strip EXIF/GPS/XMP location metadata on images server-side before storing
  const cleanBuffer =
    kind === "image" ? stripImageExif(rawBuffer, file.type) : rawBuffer;

  const extMap: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/webm": "webm",
  };
  const ext = extMap[file.type] ?? "bin";
  const token = crypto.randomUUID();
  const filename = `${Date.now()}-${token.slice(0, 8)}.${ext}`;
  const storagePath = `community/${user.id}/${filename}`;

  try {
    const bucket = getAdminStorage().bucket();
    const gcsFile = bucket.file(storagePath);
    await gcsFile.save(cleanBuffer, {
      metadata: {
        contentType: file.type,
        cacheControl: "public, max-age=31536000, immutable",
        metadata: {
          firebaseStorageDownloadTokens: token,
          uploadedBy: user.id,
          exifStripped: kind === "image" ? "true" : "false",
          scanner: scan.scannerActive,
        },
      },
      resumable: false,
    });

    const encodedPath = encodeURIComponent(storagePath);
    const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${token}`;

    return NextResponse.json({
      url,
      kind,
      storagePath,
      exifStripped: kind === "image",
      scanner: scan.scannerActive,
    });
  } catch {
    return NextResponse.json(
      { error: "Upload failed. Please try again." },
      { status: 500 }
    );
  }
}
