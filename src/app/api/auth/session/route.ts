import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { isAdminEmail } from "@/lib/env";
import { GUEST_COOKIE_NAME, getGuestIdFromCookies } from "@/lib/ai/guest-identity";
import { migrateGuestConversationsToUser } from "@/lib/ai/conversations";

const sessionSchema = z.object({
  idToken: z.string().min(10),
});

const FIVE_DAYS_MS = 60 * 60 * 24 * 5 * 1000;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = sessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid token" }, { status: 400 });
  }

  try {
    const adminAuth = getAdminAuth();
    const decoded = await adminAuth.verifyIdToken(parsed.data.idToken, true);
    const sessionCookie = await adminAuth.createSessionCookie(parsed.data.idToken, {
      expiresIn: FIVE_DAYS_MS,
    });

    // Best-effort profile sync: Firestore quota exhaustion or transient DB issues
    // must NOT prevent setting the verified Firebase __session cookie.
    let profileSynced = false;
    try {
      const adminDb = getAdminDb();
      const profileRef = adminDb.collection("profiles").doc(decoded.uid);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const snap = await Promise.race([
        profileRef.get(),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), 2500);
        }),
      ]).finally(() => {
        if (timer) clearTimeout(timer);
      });

      const shouldBeAdmin = isAdminEmail(decoded.email);

      if (snap && !snap.exists) {
        let writeTimer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          profileRef.set({
            id: decoded.uid,
            email: decoded.email ?? null,
            full_name: decoded.name ?? "",
            avatar_url: decoded.picture ?? null,
            phone: null,
            role: shouldBeAdmin ? "admin" : "customer",
            tier: "free",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }),
          new Promise<void>((resolve) => {
            writeTimer = setTimeout(() => resolve(), 2500);
          }),
        ]).finally(() => {
          if (writeTimer) clearTimeout(writeTimer);
        });
        profileSynced = true;
      } else if (snap) {
        if (shouldBeAdmin && snap.data()?.role !== "admin") {
          let updTimer: ReturnType<typeof setTimeout> | undefined;
          await Promise.race([
            profileRef.update({ role: "admin", updated_at: new Date().toISOString() }),
            new Promise<void>((resolve) => {
              updTimer = setTimeout(() => resolve(), 2500);
            }),
          ]).finally(() => {
            if (updTimer) clearTimeout(updTimer);
          });
        }
        profileSynced = true;
      }

      if (shouldBeAdmin && !decoded.admin) {
        await adminAuth.setCustomUserClaims(decoded.uid, { admin: true });
      }
    } catch (dbErr) {
      console.warn(
        "Session profile sync skipped (non-fatal):",
        dbErr instanceof Error ? dbErr.message : dbErr
      );
    }

    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      new URL(request.url).protocol === "https:";
    const cookieStore = await cookies();
    cookieStore.set("__session", sessionCookie, {
      httpOnly: true,
      secure: isHttps,
      sameSite: "lax",
      path: "/",
      maxAge: FIVE_DAYS_MS / 1000,
    });

    const guestId = await getGuestIdFromCookies();
    if (guestId) {
      try {
        let migTimer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          migrateGuestConversationsToUser(guestId, decoded.uid),
          new Promise<void>((resolve) => {
            migTimer = setTimeout(() => resolve(), 2000);
          }),
        ]).finally(() => {
          if (migTimer) clearTimeout(migTimer);
        });
      } catch (err) {
        console.error(
          "Guest conversation migration failed:",
          err instanceof Error ? err.message : "unknown"
        );
      }
      cookieStore.delete(GUEST_COOKIE_NAME);
    }

    return NextResponse.json({ ok: true, profileSynced });
  } catch (err) {
    console.error("Session creation failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Authentication failed" }, { status: 401 });
  }
}

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete("__session");
  return NextResponse.json({ ok: true });
}
