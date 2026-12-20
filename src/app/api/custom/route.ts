import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, getAdminStorage, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  getCustomUploadLimits,
  getExtension,
  parseStlGeometry,
  sniffCustomFileContent,
} from "@/lib/custom/files";
import { checkProhibitedCustomRequest } from "@/lib/custom/prohibited";
import type {
  CustomFileRecord,
  CustomRateCard,
  CustomRequest,
  CustomRequestStatus,
} from "@/lib/custom/types";

const CreateCustomSchema = z.object({
  type: z.enum(["3d-print", "custom-design", "custom-build", "custom-pcb"]),
  title: z.string().min(3).max(120),
  description: z.string().min(10).max(4000),
  quantity: z.number().int().min(1).max(10000),
  neededBy: z.string().max(40).optional().nullable(),
  budgetInr: z.number().int().min(1).max(10_000_000).optional().nullable(),
  contactPreference: z.enum(["email", "phone", "in_app"]).default("email"),
  contactValue: z.string().max(160).optional().nullable(),
  materialChoice: z.string().max(80).optional().nullable(),
  colourChoice: z.string().max(80).optional().nullable(),
  finishChoice: z.string().max(80).optional().nullable(),
  rightsAccepted: z.literal(true),
});

export function computeStlEstimateInr(
  volumeCm3: number,
  quantity: number,
  rateCard: CustomRateCard | null | undefined
): number | null {
  if (!rateCard || volumeCm3 <= 0) return null;
  const perCm3 = rateCard.perCm3Inr ?? 0;
  if (perCm3 <= 0) return null;
  const raw = Math.round(volumeCm3 * perCm3 * quantity);
  return Math.max(rateCard.minimumChargeInr ?? 0, raw);
}

export async function GET(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ requests: [], options: [], rateCard: null });
  }

  const db = getAdminDb();
  const [reqSnap, optSnap, rateSnap] = await Promise.all([
    db
      .collection("custom_requests")
      .where("userId", "==", user.id)
      .orderBy("createdAt", "desc")
      .limit(50)
      .get(),
    db.collection("custom_options").get(),
    db.collection("custom_rates").doc("default").get(),
  ]);

  const requests = reqSnap.docs.map((d) => {
    const data = d.data() as CustomRequest;
    // Strip internalNotes for non-admin user view
    const { internalNotes: _omit, ...safe } = data;
    void _omit;
    return { ...safe, id: d.id };
  });

  return NextResponse.json({
    requests,
    options: optSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    rateCard: rateSnap.exists ? rateSnap.data() : null,
  });
}

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json(
      { code: "SIGNIN_REQUIRED", error: "Please sign in to submit a custom project request." },
      { status: 401 }
    );
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Invalid multipart form data." }, { status: 400 });
  }

  const budgetRaw = formData.get("budgetInr");
  const parsed = CreateCustomSchema.safeParse({
    type: String(formData.get("type") ?? ""),
    title: String(formData.get("title") ?? "").trim(),
    description: String(formData.get("description") ?? "").trim(),
    quantity: Number.parseInt(String(formData.get("quantity") ?? "1"), 10),
    neededBy: formData.get("neededBy") ? String(formData.get("neededBy")).trim() : null,
    budgetInr: budgetRaw && String(budgetRaw).trim() ? Number.parseInt(String(budgetRaw), 10) : null,
    contactPreference: String(formData.get("contactPreference") ?? "email"),
    contactValue: formData.get("contactValue") ? String(formData.get("contactValue")).trim() : null,
    materialChoice: formData.get("materialChoice") ? String(formData.get("materialChoice")).trim() : null,
    colourChoice: formData.get("colourChoice") ? String(formData.get("colourChoice")).trim() : null,
    finishChoice: formData.get("finishChoice") ? String(formData.get("finishChoice")).trim() : null,
    rightsAccepted: formData.get("rightsAccepted") === "true",
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please fill all required fields and confirm design rights." },
      { status: 400 }
    );
  }

  const limits = getCustomUploadLimits();
  const uploadedFiles = formData
    .getAll("files")
    .filter((f): f is File => f instanceof File && f.size > 0);

  if (uploadedFiles.length > limits.maxFiles) {
    return NextResponse.json(
      { error: `Maximum ${limits.maxFiles} files allowed per request.` },
      { status: 400 }
    );
  }

  const requestId = `cr_${crypto.randomBytes(6).toString("hex")}`;
  const fileRecords: CustomFileRecord[] = [];
  const preparedBuffers: { path: string; buffer: Buffer; contentType: string }[] = [];
  let totalStlVolumeCm3 = 0;

  for (const file of uploadedFiles) {
    if (file.size > limits.maxFileBytes) {
      return NextResponse.json(
        { error: `File "${file.name}" exceeds the ${limits.maxFileMb} MB limit.` },
        { status: 400 }
      );
    }

    const arrayBuf = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuf);
    const sniff = sniffCustomFileContent(file.name, bytes);
    if (!sniff.valid) {
      return NextResponse.json(
        { error: `File "${file.name}" rejected: ${sniff.reason}` },
        { status: 400 }
      );
    }

    const ext = getExtension(file.name);
    const stlMetrics = ext === ".stl" ? parseStlGeometry(bytes) : null;
    if (stlMetrics) {
      totalStlVolumeCm3 += stlMetrics.volumeCm3;
    }

    const fileId = `f_${crypto.randomBytes(5).toString("hex")}`;
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
    const storagePath = `custom/${user.id}/${requestId}/${fileId}_${safeName}`;

    fileRecords.push({
      fileId,
      name: file.name,
      extension: ext,
      sizeBytes: file.size,
      storagePath,
      stlMetrics,
    });
    preparedBuffers.push({
      path: storagePath,
      buffer: Buffer.from(bytes),
      contentType: file.type || "application/octet-stream",
    });
  }

  const prohibited = checkProhibitedCustomRequest({
    title: parsed.data.title,
    description: parsed.data.description,
  });

  const status: CustomRequestStatus = prohibited.flagged ? "needs_review" : "submitted";
  const now = new Date().toISOString();

  let rateCard: CustomRateCard | null = null;
  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const rateSnap = await db.collection("custom_rates").doc("default").get();
    if (rateSnap.exists) {
      rateCard = rateSnap.data() as CustomRateCard;
    }

    const bucket = getAdminStorage().bucket();
    for (const item of preparedBuffers) {
      await bucket.file(item.path).save(item.buffer, {
        contentType: item.contentType,
        metadata: { cacheControl: "private, max-age=300" },
      });
    }

    const estimatedPriceInr = computeStlEstimateInr(
      totalStlVolumeCm3,
      parsed.data.quantity,
      rateCard
    );

    const record: CustomRequest = {
      id: requestId,
      userId: user.id,
      userEmail: user.email ?? null,
      type: parsed.data.type,
      title: parsed.data.title,
      description: parsed.data.description,
      quantity: parsed.data.quantity,
      neededBy: parsed.data.neededBy ?? null,
      budgetInr: parsed.data.budgetInr ?? null,
      contactPreference: parsed.data.contactPreference,
      contactValue: parsed.data.contactValue ?? user.email ?? null,
      materialChoice: parsed.data.materialChoice ?? null,
      colourChoice: parsed.data.colourChoice ?? null,
      finishChoice: parsed.data.finishChoice ?? null,
      files: fileRecords,
      estimatedPriceInr,
      status,
      prohibitedFlagReason: prohibited.flagged ? prohibited.reasons.join("; ") : null,
      rightsAccepted: true,
      rightsAcceptedAt: now,
      quote: null,
      createdAt: now,
      updatedAt: now,
    };

    await db.collection("custom_requests").doc(requestId).set(record);
    await db
      .collection("custom_requests")
      .doc(requestId)
      .collection("events")
      .add({
        status,
        actor: user.id,
        note: prohibited.flagged
          ? "Flagged for compliance review on submission."
          : "Request submitted.",
        createdAt: now,
      });

    return NextResponse.json(
      {
        id: requestId,
        status,
        estimatedPriceInr,
        needsReview: prohibited.flagged,
        message: prohibited.flagged
          ? "Your request has been placed under review by our team to verify it meets our safety and design-rights guidelines."
          : "Custom project request submitted.",
      },
      { status: 201 }
    );
  }

  return NextResponse.json(
    {
      id: requestId,
      status,
      needsReview: prohibited.flagged,
      message: "Custom project request recorded.",
    },
    { status: 201 }
  );
}
