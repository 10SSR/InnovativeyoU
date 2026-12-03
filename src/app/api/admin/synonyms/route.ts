import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { invalidateSearchIndexCache } from "@/lib/search/index-builder";

const synonymSchema = z.object({
  term: z.string().min(1).max(80),
  synonyms: z.array(z.string().min(1)).min(1),
});

export async function GET() {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = getAdminDb();
  const snap = await db.collection("search_synonyms").get();
  return NextResponse.json({ synonyms: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
}

export async function POST(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = synonymSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid synonym" }, { status: 400 });

  const term = parsed.data.term.trim().toLowerCase();
  const db = getAdminDb();
  const synonym = {
    id: term,
    term,
    synonyms: parsed.data.synonyms.map((s) => s.trim().toLowerCase()),
    created_at: new Date().toISOString(),
  };
  await db.collection("search_synonyms").doc(term).set(synonym);
  invalidateSearchIndexCache();
  return NextResponse.json({ synonym }, { status: 201 });
}

export async function DELETE(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const db = getAdminDb();
  await db.collection("search_synonyms").doc(id).delete();
  invalidateSearchIndexCache();
  return NextResponse.json({ deleted: true });
}
