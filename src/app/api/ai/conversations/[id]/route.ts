import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getGuestIdFromCookies } from "@/lib/ai/guest-identity";
import {
  deleteConversation,
  getConversationWithMessages,
  renameConversation,
  type ConversationOwner,
} from "@/lib/ai/conversations";

const renameSchema = z.object({
  title: z.string().trim().min(1).max(100),
});

async function resolveOwner(request: Request): Promise<ConversationOwner | null> {
  const { user } = await getCurrentUserAndProfile(request);
  if (user) {
    return { ownerType: "user", ownerId: user.id };
  }
  const guestId = await getGuestIdFromCookies();
  if (guestId) {
    return { ownerType: "guest", ownerId: guestId };
  }
  return null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const owner = await resolveOwner(request);
  if (!owner) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const result = await getConversationWithMessages(owner, id);
  if (!result) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }

  return NextResponse.json(result);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const owner = await resolveOwner(request);
  if (!owner) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = renameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid title" }, { status: 400 });
  }

  const { id } = await context.params;
  const ok = await renameConversation(owner, id, parsed.data.title);
  if (!ok) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, title: parsed.data.title });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const owner = await resolveOwner(request);
  if (!owner) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const ok = await deleteConversation(owner, id);
  if (!ok) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
