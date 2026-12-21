import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminAuth, getAdminDb, getAdminStorage } from "@/lib/firebase/admin";
import { deleteAllUserConversations } from "@/lib/ai/conversations";

const updateProfileSchema = z.object({
  full_name: z.string().min(1).max(120).optional(),
  phone: z.string().max(20).optional().nullable(),
  avatar_url: z.string().url().optional().nullable(),
  preferences: z
    .object({
      theme: z.enum(["dark", "light", "system"]).optional(),
      experienceLevel: z.enum(["beginner", "intermediate", "pro"]).optional(),
      preferredPlatform: z.enum(["arduino", "esp32", "pico", "any"]).optional(),
      preferredVoltage: z.enum(["3.3V", "5V", "any"]).optional(),
    })
    .optional(),
});

export async function GET() {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user || !profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ profile });
}

export async function PATCH(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile data" }, { status: 400 });
  }

  const db = getAdminDb();
  const ref = db.collection("profiles").doc(user.id);
  await ref.set(
    { ...parsed.data, updated_at: new Date().toISOString() },
    { merge: true }
  );
  const updated = (await ref.get()).data();
  return NextResponse.json({ profile: updated });
}

export async function DELETE() {
  const { user } = await getCurrentUserAndProfile();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getAdminDb();
    const bucket = getAdminStorage().bucket();

    // Remove user's avatars & project-files from Firebase Storage
    await bucket.deleteFiles({ prefix: `avatars/${user.id}/` }).catch(() => {});
    await bucket.deleteFiles({ prefix: `project-files/${user.id}/` }).catch(() => {});

    // Remove all AI chat conversations & messages for this user
    await deleteAllUserConversations(user.id).catch(() => {});

    // Check if user has orders (preserve statutory GST invoice records anonymized)
    const ordersSnap = await db
      .collection("orders")
      .where("user_id", "==", user.id)
      .limit(1)
      .get();

    const batch = db.batch();
    const addrSnap = await db.collection("addresses").where("user_id", "==", user.id).get();
    addrSnap.docs.forEach((d) => batch.delete(d.ref));

    const projSnap = await db.collection("projects").where("user_id", "==", user.id).get();
    projSnap.docs.forEach((d) => batch.delete(d.ref));

    const wishSnap = await db.collection("wishlists").where("user_id", "==", user.id).get();
    wishSnap.docs.forEach((d) => batch.delete(d.ref));

    if (!ordersSnap.empty) {
      batch.set(
        db.collection("profiles").doc(user.id),
        { full_name: "Deleted User", email: null, phone: null, avatar_url: null },
        { merge: true }
      );
      await batch.commit();
      await getAdminAuth().deleteUser(user.id);
      const cookieStore = await cookies();
      cookieStore.delete("__session");
      return NextResponse.json({
        deleted: true,
        note: "Personal data removed; anonymized order records retained for statutory GST compliance.",
      });
    }

    batch.delete(db.collection("profiles").doc(user.id));
    await batch.commit();
    await getAdminAuth().deleteUser(user.id);

    const cookieStore = await cookies();
    cookieStore.delete("__session");
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("Account deletion error:", err);
    return NextResponse.json({ error: "Failed to delete account" }, { status: 500 });
  }
}
