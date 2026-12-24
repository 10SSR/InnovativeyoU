import { NextResponse } from "next/server";
import { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  checkSpam,
  createAnswerSchema,
  enforceCommunityRateLimit,
} from "@/lib/community/safety";
import {
  createNotification,
  flagItemForModeration,
  getAuthorSummaries,
  getBlockedUidSet,
  toPublicSummary,
} from "@/lib/community/server";
import type { CommunityQuestion, QuestionAnswer } from "@/types/community";

export async function GET(
  request: Request,
  context: { params: Promise<{ qid: string }> }
) {
  const { qid } = await context.params;
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  const { user, profile } = await getCurrentUserAndProfile(request);
  const viewerUid = user?.id ?? null;
  const isAdmin = profile?.role === "admin";
  const db = getAdminDb();

  const qSnap = await db.collection("questions").doc(qid).get();
  if (!qSnap.exists) {
    return NextResponse.json({ error: "Question not found." }, { status: 404 });
  }
  const qData = { id: qSnap.id, ...qSnap.data() } as CommunityQuestion;
  if (qData.moderationStatus !== "live" && qData.authorUid !== viewerUid && !isAdmin) {
    return NextResponse.json({ error: "Question not found." }, { status: 404 });
  }

  const blockedSet = await getBlockedUidSet(viewerUid);
  const aSnap = await db
    .collection("questions")
    .doc(qid)
    .collection("answers")
    .orderBy("upvotes", "desc")
    .get();

  const rawAnswers: QuestionAnswer[] = aSnap.docs
    .map((d) => ({ id: d.id, questionId: qid, ...d.data() }) as QuestionAnswer)
    .filter((a) => (a.status === "live" || isAdmin) && !blockedSet.has(a.authorUid));

  const upvotedSet = new Set<string>();
  if (viewerUid && rawAnswers.length > 0) {
    const upSnaps = await db.getAll(
      ...rawAnswers.map((a) =>
        db.collection("questions").doc(qid).collection("answers").doc(a.id).collection("upvotes").doc(viewerUid)
      )
    );
    upSnaps.forEach((s, i) => {
      if (s.exists) upvotedSet.add(rawAnswers[i]!.id);
    });
  }

  const authors = await getAuthorSummaries([
    qData.authorUid,
    ...rawAnswers.map((a) => a.authorUid),
  ]);

  const answers = rawAnswers
    .map((a) => ({
      ...a,
      author: authors.get(a.authorUid) ?? toPublicSummary(a.authorUid, null),
      viewerUpvoted: upvotedSet.has(a.id),
    }))
    .sort((a, b) => {
      if (a.id === qData.acceptedAnswerId) return -1;
      if (b.id === qData.acceptedAnswerId) return 1;
      return b.upvotes - a.upvotes;
    });

  return NextResponse.json({
    question: {
      ...qData,
      author: authors.get(qData.authorUid) ?? toPublicSummary(qData.authorUid, null),
    },
    answers,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ qid: string }> }
) {
  const { qid } = await context.params;
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in to post an answer." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  const rate = await enforceCommunityRateLimit("answer", user.id);
  if (!rate.allowed) {
    return NextResponse.json({ error: rate.message }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createAnswerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Answer must be at least 5 characters." }, { status: 400 });
  }

  const db = getAdminDb();
  const qRef = db.collection("questions").doc(qid);
  const qSnap = await qRef.get();
  if (!qSnap.exists) {
    return NextResponse.json({ error: "Question not found." }, { status: 404 });
  }
  const qAuthorUid = String(qSnap.data()!.authorUid);

  const spam = checkSpam(parsed.data.body);
  const status = spam.flagged ? "flagged" : "live";
  const now = new Date().toISOString();

  const answerData = {
    authorUid: user.id,
    body: parsed.data.body.trim(),
    upvotes: 0,
    isIU: false as const,
    status,
    createdAt: now,
  };

  const aRef = await qRef.collection("answers").add(answerData);
  if (status === "live") {
    await qRef.update({ answersCount: FieldValue.increment(1) });
    await createNotification(qAuthorUid, {
      type: "answer",
      actorUid: user.id,
      refPath: `/community/qa/${qid}`,
      snippet: answerData.body,
    });
  } else {
    await flagItemForModeration({
      targetPath: `questions/${qid}/answers/${aRef.id}`,
      targetType: "answer",
      reasons: spam.reasons,
      authorUid: user.id,
    });
  }

  const authors = await getAuthorSummaries([user.id]);
  return NextResponse.json(
    {
      answer: {
        id: aRef.id,
        questionId: qid,
        ...answerData,
        viewerUpvoted: false,
        author: authors.get(user.id) ?? toPublicSummary(user.id, null),
      },
      flagged: spam.flagged,
    },
    { status: 201 }
  );
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept"), answerId: z.string().min(1) }),
  z.object({ action: z.literal("upvote"), answerId: z.string().min(1) }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ qid: string }> }
) {
  const { qid } = await context.params;
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  const db = getAdminDb();
  const qRef = db.collection("questions").doc(qid);

  if (parsed.data.action === "accept") {
    const qSnap = await qRef.get();
    if (!qSnap.exists) {
      return NextResponse.json({ error: "Question not found." }, { status: 404 });
    }
    if (String(qSnap.data()!.authorUid) !== user.id) {
      return NextResponse.json(
        { error: "Only the question author can mark an answer accepted." },
        { status: 403 }
      );
    }
    const aRef = qRef.collection("answers").doc(parsed.data.answerId);
    const aSnap = await aRef.get();
    if (!aSnap.exists) {
      return NextResponse.json({ error: "Answer not found." }, { status: 404 });
    }

    await qRef.update({
      status: "solved",
      acceptedAnswerId: parsed.data.answerId,
      updatedAt: new Date().toISOString(),
    });
    await createNotification(String(aSnap.data()!.authorUid), {
      type: "answer_accepted",
      actorUid: user.id,
      refPath: `/community/qa/${qid}`,
      snippet: String(qSnap.data()!.title ?? ""),
    });
    return NextResponse.json({
      status: "solved",
      acceptedAnswerId: parsed.data.answerId,
    });
  }

  // Upvote toggle
  const aRef = qRef.collection("answers").doc(parsed.data.answerId);
  const upRef = aRef.collection("upvotes").doc(user.id);
  const result = await db.runTransaction(async (tx) => {
    const [aSnap, upSnap] = await Promise.all([tx.get(aRef), tx.get(upRef)]);
    if (!aSnap.exists) throw new Error("NOT_FOUND");
    if (upSnap.exists) {
      tx.delete(upRef);
      tx.update(aRef, { upvotes: FieldValue.increment(-1) });
      return { upvoted: false, upvotes: Math.max(0, Number(aSnap.data()!.upvotes ?? 1) - 1) };
    }
    tx.set(upRef, { uid: user.id, createdAt: new Date().toISOString() });
    tx.update(aRef, { upvotes: FieldValue.increment(1) });
    return { upvoted: true, upvotes: Number(aSnap.data()!.upvotes ?? 0) + 1 };
  });

  return NextResponse.json(result);
}
