import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { getFilteredProducts } from "@/lib/catalogue/queries";
import { renderGuidePdf } from "@/lib/guides/pdf-renderer";
import { buildProjectWiringGuide } from "@/lib/workspace/wiring-diagram";
import type { DesignCheckBomPart, DesignCheckConnection } from "@/lib/workspace/rules";
import type { Product, Project } from "@/types/domain";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const db = getAdminDb();
  const projRef = db.collection("projects").doc(id);
  const projSnap = await projRef.get();
  if (!projSnap.exists || projSnap.data()?.user_id !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const project = projSnap.data() as Project;
  const [itemsSnap, connectionsSnap, lessonsSnap, testsSnap, { products }] = await Promise.all([
    db.collection("project_items").where("project_id", "==", id).get(),
    projRef.collection("connections").get(),
    projRef.collection("lessons").get(),
    projRef.collection("tests").get(),
    getFilteredProducts({ pageSize: 100 }),
  ]);

  const prodById = new Map<string, Product>(products.map((p) => [p.id, p]));
  const bomParts: DesignCheckBomPart[] = itemsSnap.docs.map((d) => {
    const data = d.data() as { product_id: string; quantity?: number };
    const prod = prodById.get(data.product_id);
    return {
      id: prod?.id ?? data.product_id,
      sku: prod?.sku ?? null,
      name: prod?.name ?? data.product_id,
      qty: typeof data.quantity === "number" ? data.quantity : 1,
      pinData: null,
    };
  });

  const connections = connectionsSnap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  })) as DesignCheckConnection[];

  const guide = buildProjectWiringGuide(project.name, bomParts, connections);

  const lessons = lessonsSnap.docs.map((d) => d.data() as { title?: string; whatHappened?: string });
  const tests = testsSnap.docs.map((d) => d.data() as { name?: string; status?: string; measured?: string });

  guide.commonMistakesOverall = lessons
    .map((l) => `${l.title ?? "Lesson"}: ${l.whatHappened ?? ""}`.trim())
    .filter(Boolean);
  guide.techniques = tests
    .map((t) => `Test [${t.status ?? "pending"}]: ${t.name ?? ""} (${t.measured || "not measured"})`)
    .filter(Boolean);

  const pdfBuffer = await renderGuidePdf(guide, { guideId: `project-${id}` });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${project.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")}-complete-guide.pdf"`,
    },
  });
}
