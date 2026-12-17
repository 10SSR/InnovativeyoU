import { NextResponse } from "next/server";
import { getCategories } from "@/lib/catalogue/queries";

export async function GET() {
  try {
    const categories = await getCategories();
    // Put Project Kits first if present, otherwise keep Firestore sort_order
    const sorted = [...categories].sort((a, b) => {
      const aIsKit = /kit/i.test(a.slug) || /kit/i.test(a.name);
      const bIsKit = /kit/i.test(b.slug) || /kit/i.test(b.name);
      if (aIsKit && !bIsKit) return -1;
      if (!aIsKit && bIsKit) return 1;
      return (a.sort_order ?? 0) - (b.sort_order ?? 0);
    });
    return NextResponse.json(
      { categories: sorted },
      {
        headers: {
          "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
        },
      }
    );
  } catch {
    return NextResponse.json({ categories: [] }, { status: 200 });
  }
}
