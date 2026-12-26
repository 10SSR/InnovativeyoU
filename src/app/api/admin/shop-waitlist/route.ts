import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

export interface WaitlistEntryRow {
  id: string;
  email: string;
  uid: string | null;
  productIds: string[];
  categories: string[];
  note: string;
  source: string;
  createdAt: string;
  updatedAt?: string;
}

export async function GET(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const format = url.searchParams.get("format");

  const db = getAdminDb();
  const snap = await db
    .collection("shopWaitlist")
    .orderBy("createdAt", "desc")
    .limit(500)
    .get();

  const entries: WaitlistEntryRow[] = snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      email: String(d.email ?? ""),
      uid: typeof d.uid === "string" ? d.uid : null,
      productIds: Array.isArray(d.productIds) ? d.productIds.map(String) : [],
      categories: Array.isArray(d.categories) ? d.categories.map(String) : [],
      note: typeof d.note === "string" ? d.note : "",
      source: typeof d.source === "string" ? d.source : "shop",
      createdAt: typeof d.createdAt === "string" ? d.createdAt : "",
      updatedAt: typeof d.updatedAt === "string" ? d.updatedAt : undefined,
    };
  });

  if (format === "csv") {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const header = ["ID", "Email", "UID", "Products", "Categories", "Note", "Source", "Created At"];
    const rows = entries.map((e) =>
      [
        esc(e.id),
        esc(e.email),
        esc(e.uid ?? ""),
        esc(e.productIds.join("; ")),
        esc(e.categories.join("; ")),
        esc(e.note),
        esc(e.source),
        esc(e.createdAt),
      ].join(",")
    );
    const csv = [header.join(","), ...rows].join("\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="shop-waitlist.csv"',
      },
    });
  }

  const productCounts: Record<string, number> = {};
  const categoryCounts: Record<string, number> = {};
  for (const e of entries) {
    for (const pid of e.productIds) {
      productCounts[pid] = (productCounts[pid] ?? 0) + 1;
    }
    for (const cat of e.categories) {
      categoryCounts[cat] = (categoryCounts[cat] ?? 0) + 1;
    }
  }

  const MIN_SAMPLE_FOR_COUNTS = 5;
  const enoughData = entries.length >= MIN_SAMPLE_FOR_COUNTS;

  return NextResponse.json({
    total: entries.length,
    enoughData,
    minSample: MIN_SAMPLE_FOR_COUNTS,
    productCounts: enoughData
      ? Object.entries(productCounts)
          .sort((a, b) => b[1] - a[1])
          .map(([productId, count]) => ({ productId, count }))
      : [],
    categoryCounts: enoughData
      ? Object.entries(categoryCounts)
          .sort((a, b) => b[1] - a[1])
          .map(([category, count]) => ({ category, count }))
      : [],
    entries,
  });
}
