import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import type { PartPinProfile } from "@/lib/workspace/rules";
import { AdminPinsClient } from "@/components/admin/admin-pins-client";

async function AdminPinsContent() {
  await connection();
  const admin = await requireAdminUser();
  if (!admin) redirect("/");

  const db = getAdminDb();
  const snap = await db.collection("parts_pins").get();
  const pins = snap.docs.map((d) => ({ sku: d.id, ...d.data() }) as PartPinProfile);

  return <AdminPinsClient initialPins={pins} />;
}

export default function AdminPinsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted">Loading pin database...</div>}>
      <AdminPinsContent />
    </Suspense>
  );
}
