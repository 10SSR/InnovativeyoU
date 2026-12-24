import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { createNotification } from "@/lib/community/server";
import type { CommunityReport } from "@/types/community";

export async function GET(request: Request) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ reports: [] });
  }

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status") ?? "open";
  const db = getAdminDb();

  let query = db.collection("reports").orderBy("createdAt", "desc").limit(100);
  if (statusFilter !== "all") {
    query = db
      .collection("reports")
      .where("status", "==", statusFilter)
      .orderBy("createdAt", "desc")
      .limit(100);
  }

  const snap = await query.get();
  const reports: CommunityReport[] = [];

  for (const doc of snap.docs) {
    const r = { id: doc.id, ...doc.data() } as CommunityReport;
    try {
      const targetSnap = await db.doc(r.targetPath).get();
      if (targetSnap.exists) {
        const td = targetSnap.data()!;
        r.targetPreview = {
          caption: typeof td.caption === "string" ? td.caption.slice(0, 200) : undefined,
          text: typeof td.text === "string" ? td.text.slice(0, 200) : undefined,
          title: typeof td.title === "string" ? td.title.slice(0, 200) : undefined,
          authorUid: typeof td.authorUid === "string" ? td.authorUid : undefined,
          username: typeof td.username === "string" ? td.username : undefined,
          status: typeof td.status === "string" ? td.status : undefined,
        };
      }
    } catch {
      r.targetPreview = null;
    }
    reports.push(r);
  }

  return NextResponse.json({ reports });
}

const moderationActionSchema = z.object({
  reportId: z.string().min(1),
  action: z.enum(["hide", "remove", "warn", "suspend", "dismiss", "restore"]),
  note: z.string().max(500).optional().default(""),
});

export async function PATCH(request: Request) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = moderationActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid moderation action." }, { status: 400 });
  }

  const db = getAdminDb();
  const reportRef = db.collection("reports").doc(parsed.data.reportId);
  const reportSnap = await reportRef.get();
  if (!reportSnap.exists) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }

  const report = reportSnap.data() as CommunityReport;
  const targetRef = db.doc(report.targetPath);
  const targetSnap = await targetRef.get().catch(() => null);
  const targetAuthorUid = targetSnap?.exists
    ? String(targetSnap.data()?.authorUid ?? targetSnap.data()?.uid ?? "")
    : "";
  const now = new Date().toISOString();

  if (parsed.data.action === "hide" && targetSnap?.exists) {
    if (report.targetPath.startsWith("questions/") && !report.targetPath.includes("/answers/")) {
      await targetRef.update({ moderationStatus: "hidden" });
    } else {
      await targetRef.update({ status: "hidden" });
    }
  } else if (parsed.data.action === "remove" && targetSnap?.exists) {
    if (report.targetPath.startsWith("questions/") && !report.targetPath.includes("/answers/")) {
      await targetRef.update({ moderationStatus: "removed" });
    } else {
      await targetRef.update({ status: "removed" });
    }
  } else if (parsed.data.action === "restore" && targetSnap?.exists) {
    if (report.targetPath.startsWith("questions/") && !report.targetPath.includes("/answers/")) {
      await targetRef.update({ moderationStatus: "live" });
    } else {
      await targetRef.update({ status: "live" });
    }
  } else if (parsed.data.action === "warn" && targetAuthorUid) {
    await createNotification(targetAuthorUid, {
      type: "moderation",
      actorUid: "system:moderation",
      refPath: "/community",
      snippet: parsed.data.note || "Please review the InnovativeyoU community guidelines.",
    });
  } else if (parsed.data.action === "suspend" && targetAuthorUid) {
    await db.collection("users").doc(targetAuthorUid).set(
      { isSuspended: true, updatedAt: now },
      { merge: true }
    );
    await createNotification(targetAuthorUid, {
      type: "moderation",
      actorUid: "system:moderation",
      refPath: "/community",
      snippet: parsed.data.note || "Your community account has been suspended pending review.",
    });
  }

  const nextStatus = parsed.data.action === "dismiss" ? "dismissed" : "actioned";
  await reportRef.update({
    status: nextStatus,
    actionTaken: parsed.data.action,
    resolvedBy: admin.user.id,
    resolvedAt: now,
  });

  await db.collection("audit_log").add({
    actor_id: admin.user.id,
    action: `community_moderation_${parsed.data.action}`,
    target: report.targetPath,
    report_id: parsed.data.reportId,
    note: parsed.data.note,
    created_at: now,
  });

  return NextResponse.json({ status: nextStatus, actionTaken: parsed.data.action });
}
