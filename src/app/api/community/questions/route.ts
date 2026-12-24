import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  checkSpam,
  createQuestionSchema,
  enforceCommunityRateLimit,
} from "@/lib/community/safety";
import {
  flagItemForModeration,
  getAuthorSummaries,
  getBlockedUidSet,
  toPublicSummary,
} from "@/lib/community/server";
import type { CommunityQuestion } from "@/types/community";

export async function GET(request: Request) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ questions: [] });
  }

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status"); // open | solved
  const tagFilter = searchParams.get("tag")?.trim().toLowerCase();

  const { user } = await getCurrentUserAndProfile(request);
  const blockedSet = await getBlockedUidSet(user?.id ?? null);
  const db = getAdminDb();

  let list: CommunityQuestion[] = [];
  try {
    const query = db
      .collection("questions")
      .where("moderationStatus", "==", "live")
      .orderBy("createdAt", "desc")
      .limit(50);

    const snap = await query.get();
    list = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as CommunityQuestion)
      .filter((q) => !blockedSet.has(q.authorUid));
  } catch (err) {
    const code = (err as { code?: number | string })?.code;
    const message = err instanceof Error ? err.message : "";
    const isMissingIndex =
      code === 9 ||
      code === "failed-precondition" ||
      message.toLowerCase().includes("requires an index");
    if (!isMissingIndex) {
      console.error("[community/questions] Firestore query error:", code, message);
      return NextResponse.json(
        { error: "We couldn't load questions right now. Please try again." },
        { status: 503 }
      );
    }
    const fallbackSnap = await db
      .collection("questions")
      .where("moderationStatus", "==", "live")
      .limit(80)
      .get();
    list = fallbackSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as CommunityQuestion)
      .filter((q) => !blockedSet.has(q.authorUid))
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  }

  if (statusFilter === "open" || statusFilter === "solved") {
    list = list.filter((q) => q.status === statusFilter);
  }
  if (tagFilter) {
    list = list.filter((q) =>
      (q.tags ?? []).some((t) => t.toLowerCase() === tagFilter)
    );
  }

  const authors = await getAuthorSummaries(list.map((q) => q.authorUid));
  const hydrated = list.map((q) => ({
    ...q,
    author: authors.get(q.authorUid) ?? toPublicSummary(q.authorUid, null),
  }));

  return NextResponse.json({ questions: hydrated });
}

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in to ask a question." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  const rate = await enforceCommunityRateLimit("question", user.id);
  if (!rate.allowed) {
    return NextResponse.json({ error: rate.message }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please provide a clear title (8+ chars) and details (15+ chars)." },
      { status: 400 }
    );
  }

  const spam = checkSpam(`${parsed.data.title}\n${parsed.data.body}`);
  const moderationStatus = spam.flagged ? "flagged" : "live";
  const now = new Date().toISOString();
  const normalizedTags = Array.from(
    new Set(
      parsed.data.tags
        .map((t) => t.trim().replace(/^#/, "").toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, 10);

  const db = getAdminDb();
  const questionDoc = {
    authorUid: user.id,
    title: parsed.data.title.trim(),
    body: parsed.data.body.trim(),
    media: parsed.data.media,
    tags: normalizedTags,
    status: "open" as const,
    acceptedAnswerId: null,
    iuAnswerDraft: null,
    iuAnswerDraftAt: null,
    answersCount: 0,
    moderationStatus,
    createdAt: now,
    updatedAt: now,
  };

  const ref = await db.collection("questions").add(questionDoc);
  if (spam.flagged) {
    await flagItemForModeration({
      targetPath: `questions/${ref.id}`,
      targetType: "question",
      reasons: spam.reasons,
      authorUid: user.id,
    });
  }

  const authors = await getAuthorSummaries([user.id]);
  return NextResponse.json(
    {
      question: {
        id: ref.id,
        ...questionDoc,
        author: authors.get(user.id) ?? toPublicSummary(user.id, null),
      },
      flagged: spam.flagged,
    },
    { status: 201 }
  );
}
