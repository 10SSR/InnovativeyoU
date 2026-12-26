import { NextResponse } from "next/server";
import { getEnrichedPartsLibrary } from "@/lib/studio/catalogue-lookup";

export async function GET() {
  try {
    const parts = await getEnrichedPartsLibrary();
    return NextResponse.json({ parts });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load parts library" },
      { status: 500 }
    );
  }
}
