import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, getAdminStorage } from "@/lib/firebase/admin";

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/json",
  "application/zip",
]);
const MAX_SIZE_BYTES = 10 * 1024 * 1024;

export async function GET(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const fileId = new URL(request.url).searchParams.get("fileId");
  if (!fileId) return NextResponse.json({ error: "fileId required" }, { status: 400 });

  const db = getAdminDb();
  const fileSnap = await db.collection("project_files").doc(fileId).get();
  if (!fileSnap.exists || fileSnap.data()?.user_id !== user.id) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const bucket = getAdminStorage().bucket();
  const [url] = await bucket.file(fileSnap.data()!.storage_path).getSignedUrl({
    action: "read",
    expires: Date.now() + 60 * 1000,
  });

  return NextResponse.json({ url });
}

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const formData = await request.formData().catch(() => null);
  if (!formData) return NextResponse.json({ error: "Invalid form data" }, { status: 400 });

  const projectId = String(formData.get("projectId") ?? "");
  const file = formData.get("file") as File | null;
  if (!projectId || !file) {
    return NextResponse.json({ error: "projectId and file required" }, { status: 400 });
  }

  if (!ALLOWED_MIME.has(file.type)) {
    return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
  }
  if (file.size > MAX_SIZE_BYTES) {
    return NextResponse.json({ error: "File exceeds 10 MB limit" }, { status: 400 });
  }

  const db = getAdminDb();
  const projSnap = await db.collection("projects").doc(projectId).get();
  if (!projSnap.exists || projSnap.data()?.user_id !== user.id) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `project-files/${user.id}/${projectId}/${Date.now()}-${safeName}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const bucket = getAdminStorage().bucket();
  await bucket.file(storagePath).save(buffer, {
    contentType: file.type,
    metadata: { cacheControl: "private, max-age=0" },
  });

  const fileRef = db.collection("project_files").doc();
  const record = {
    id: fileRef.id,
    project_id: projectId,
    user_id: user.id,
    storage_path: storagePath,
    file_name: file.name,
    mime_type: file.type,
    size_bytes: file.size,
    created_at: new Date().toISOString(),
  };
  await fileRef.set(record);
  return NextResponse.json({ file: record }, { status: 201 });
}

export async function DELETE(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const fileId = new URL(request.url).searchParams.get("fileId");
  if (!fileId) return NextResponse.json({ error: "fileId required" }, { status: 400 });

  const db = getAdminDb();
  const fileRef = db.collection("project_files").doc(fileId);
  const snap = await fileRef.get();
  if (!snap.exists || snap.data()?.user_id !== user.id) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  await getAdminStorage()
    .bucket()
    .file(snap.data()!.storage_path)
    .delete()
    .catch(() => {});
  await fileRef.delete();
  return NextResponse.json({ deleted: true });
}
