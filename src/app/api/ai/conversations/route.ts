import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getGuestIdFromCookies } from "@/lib/ai/guest-identity";
import { listConversations, type ConversationOwner } from "@/lib/ai/conversations";

export async function GET(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  const guestId = user ? null : await getGuestIdFromCookies();

  if (!user && !guestId) {
    return NextResponse.json({ conversations: [], isAuthenticated: false });
  }

  const owner: ConversationOwner = user
    ? { ownerType: "user", ownerId: user.id }
    : { ownerType: "guest", ownerId: guestId! };

  const url = new URL(request.url);
  const query = url.searchParams.get("q") ?? undefined;

  try {
    const conversations = await listConversations(owner, { query });
    return NextResponse.json({
      conversations,
      isAuthenticated: Boolean(user),
    });
  } catch (err) {
    console.error("Failed to list conversations:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Failed to load conversations" }, { status: 500 });
  }
}
