import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/security/auth";
import {
  findPlannerTraceByRef,
  getRecentPlannerTraces,
} from "@/lib/studio/planner-traces";

export async function GET(request: Request) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const url = new URL(request.url);
  const ref = url.searchParams.get("ref")?.trim();

  if (ref) {
    const trace = await findPlannerTraceByRef(ref);
    if (!trace) {
      return NextResponse.json(
        { error: `No trace found for "${ref}".`, trace: null },
        { status: 404 }
      );
    }
    return NextResponse.json({ trace });
  }

  return NextResponse.json({ traces: getRecentPlannerTraces(30) });
}
