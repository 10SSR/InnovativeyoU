import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

const pinSpecSchema = z.object({
  name: z.string().min(1).max(32),
  role: z.enum([
    "power",
    "ground",
    "gpio",
    "input_only",
    "reserved",
    "i2c",
    "spi",
    "uart",
    "analog",
    "pwm",
    "other",
  ]),
  maxCurrentMa: z.number().nullable().optional(),
  note: z.string().max(120).optional(),
});

const pinProfileSchema = z.object({
  sku: z.string().min(1).max(80),
  partName: z.string().min(1).max(160),
  verified: z.boolean(),
  componentRole: z.enum([
    "mcu",
    "sensor",
    "motor",
    "motor_driver",
    "power_supply",
    "battery",
    "comm",
    "actuator",
    "passive",
    "regulator",
    "other",
  ]),
  logicLevelV: z.number().nullable(),
  operatingVoltageMinV: z.number().nullable(),
  operatingVoltageMaxV: z.number().nullable(),
  typicalCurrentMa: z.number().nullable(),
  maxCurrentMa: z.number().nullable(),
  supplyMaxCurrentMa: z.number().nullable(),
  outputVoltageV: z.number().nullable().optional(),
  batteryCapacityMah: z.number().nullable().optional(),
  isRegulatorOrDriver: z.boolean().optional(),
  sourceNote: z.string().max(400).default(""),
  pins: z.array(pinSpecSchema).default([]),
});

export async function GET() {
  const admin = await requireAdminUser();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = getAdminDb();
  const snap = await db.collection("parts_pins").get();
  const pins = snap.docs.map((d) => ({ sku: d.id, ...d.data() }));
  return NextResponse.json({ pins });
}

export async function POST(request: Request) {
  const admin = await requireAdminUser();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = pinProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid pin profile" },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  const skuKey = parsed.data.sku.trim();
  const record = {
    ...parsed.data,
    sku: skuKey,
    updatedAt: new Date().toISOString(),
  };

  await db.collection("parts_pins").doc(skuKey).set(record, { merge: true });
  return NextResponse.json({ pinProfile: record });
}

export async function DELETE(request: Request) {
  const admin = await requireAdminUser();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const sku = searchParams.get("sku")?.trim();
  if (!sku) return NextResponse.json({ error: "Missing sku" }, { status: 400 });

  const db = getAdminDb();
  await db.collection("parts_pins").doc(sku).delete();
  return NextResponse.json({ deleted: true });
}
