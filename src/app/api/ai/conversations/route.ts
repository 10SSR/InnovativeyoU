import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getClientIp } from "@/lib/security/rate-limit";
import { getGuestIdFromCookies } from "@/lib/ai/guest-identity";
import { isGuestQuotaExhausted } from "@/lib/ai/rate-limit";
import { listConversations, type ConversationOwner } from "@/lib/ai/conversations";

export async function GET(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  const guestId = user ? null : await getGuestIdFromCookies();
  const ip = getClientIp(request);

  const signupRequired = user
    ? false
    : await isGuestQuotaExhausted({ guestId, ip });

  if (!user && !guestId) {
    return NextResponse.json({
      conversations: [],
      isAuthenticated: false,
      ...(signupRequired ? { code: "SIGNUP_REQUIRED" } : {}),
    });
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
      ...(signupRequired ? { code: "SIGNUP_REQUIRED" } : {}),
    });
  } catch (err) {
    console.error("Failed to list conversations:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Failed to load conversations" }, { status: 500 });
  }
}
