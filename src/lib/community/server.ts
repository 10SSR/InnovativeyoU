import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import type {
  CommunityPost,
  InnovatorProfile,
  NotificationType,
  PartUsedRef,
  PublicInnovatorSummary,
  ResolvedPartUsed,
} from "@/types/community";
import type { Product } from "@/types/domain";

export function toPublicSummary(
  uid: string,
  data: Partial<InnovatorProfile> | undefined | null
): PublicInnovatorSummary {
  return {
    uid,
    username: data?.username || `innovator_${uid.slice(0, 6).toLowerCase()}`,
    displayName: data?.displayName || "Innovator",
    photoURL: data?.photoURL ?? null,
    bio: data?.bio ?? "",
    verifiedBuyer: Boolean(data?.verifiedBuyer),
    badges: Array.isArray(data?.badges) ? data.badges : [],
    isPrivate: Boolean(data?.isPrivate),
  };
}

export async function getAuthorSummaries(
  uids: string[]
): Promise<Map<string, PublicInnovatorSummary>> {
  const result = new Map<string, PublicInnovatorSummary>();
  if (!isFirebaseAdminConfigured() || uids.length === 0) return result;
  const unique = Array.from(new Set(uids.filter(Boolean)));
  const db = getAdminDb();

  const refs = unique.map((uid) => db.collection("users").doc(uid));
  const snaps = await db.getAll(...refs);
  for (const snap of snaps) {
    if (snap.exists) {
      result.set(snap.id, toPublicSummary(snap.id, snap.data() as InnovatorProfile));
    } else {
      result.set(snap.id, toPublicSummary(snap.id, null));
    }
  }
  return result;
}

/**
 * Checks the existing `orders` collection server-side to determine if the user
 * has at least one paid order. Never client-settable.
 */
export async function checkUserHasPaidOrder(uid: string): Promise<boolean> {
  if (!isFirebaseAdminConfigured()) return false;
  try {
    const db = getAdminDb();
    const snap = await db
      .collection("orders")
      .where("user_id", "==", uid)
      .limit(20)
      .get();

    const paidStatuses = new Set(["paid", "processing", "shipped", "delivered", "completed"]);
    return snap.docs.some((doc) => {
      const data = doc.data();
      const status = String(data.status ?? "").toLowerCase();
      const paymentStatus = String(data.payment_status ?? "").toLowerCase();
      return (
        paidStatuses.has(status) ||
        paymentStatus === "paid" ||
        paymentStatus === "captured" ||
        Boolean(data.razorpay_payment_id)
      );
    });
  } catch {
    return false;
  }
}

export async function syncVerifiedBuyerBadge(uid: string): Promise<boolean> {
  if (!isFirebaseAdminConfigured()) return false;
  const hasPaid = await checkUserHasPaidOrder(uid);
  const db = getAdminDb();
  const ref = db.collection("users").doc(uid);
  const snap = await ref.get();
  if (snap.exists) {
    const current = Boolean(snap.data()?.verifiedBuyer);
    if (current !== hasPaid) {
      await ref.set({ verifiedBuyer: hasPaid }, { merge: true });
    }
  }
  return hasPaid;
}

/**
 * Resolves parts used in a project post directly from the live `products` catalogue.
 * Prices and stock are NEVER stored on posts.
 */
export async function resolvePartsFromCatalogue(
  parts: PartUsedRef[]
): Promise<ResolvedPartUsed[]> {
  if (!parts || parts.length === 0) return [];
  if (!isFirebaseAdminConfigured()) {
    return parts.map((p) => ({ ...p, available: false }));
  }

  const db = getAdminDb();
  const skus = Array.from(new Set(parts.map((p) => p.sku.trim()).filter(Boolean)));
  const productBySku = new Map<string, Product>();

  // Firestore `in` supports up to 30 values per query
  for (let i = 0; i < skus.length; i += 30) {
    const chunk = skus.slice(i, i + 30);
    const snap = await db
      .collection("products")
      .where("sku", "in", chunk)
      .get();
    for (const doc of snap.docs) {
      const data = doc.data() as Product;
      if (data.is_active !== false && data.published !== false) {
        productBySku.set(data.sku, { ...data, id: doc.id });
      }
    }
  }

  return parts.map((part) => {
    const prod = productBySku.get(part.sku);
    if (!prod) {
      return {
        sku: part.sku,
        qty: part.qty,
        note: part.note,
        available: false,
      };
    }
    const primaryImage =
      Array.isArray(prod.product_images) && prod.product_images.length > 0
        ? prod.product_images[0]?.url ?? null
        : null;
    return {
      sku: part.sku,
      qty: part.qty,
      note: part.note,
      available: true,
      productId: prod.id,
      slug: prod.slug,
      name: prod.name,
      pricePaise: prod.price_paise,
      mrpPaise: prod.mrp_paise,
      gstRate: prod.gst_rate ?? 18,
      imageUrl: typeof primaryImage === "string" ? primaryImage : null,
      stockQty: prod.stock_qty,
    };
  });
}

export async function getBlockedUidSet(uid: string | null): Promise<Set<string>> {
  const blocked = new Set<string>();
  if (!uid || !isFirebaseAdminConfigured()) return blocked;
  const db = getAdminDb();
  const [byMe, againstMe] = await Promise.all([
    db.collection("blocks").where("blockerUid", "==", uid).get(),
    db.collection("blocks").where("blockedUid", "==", uid).get(),
  ]);
  for (const d of byMe.docs) blocked.add(String(d.data().blockedUid));
  for (const d of againstMe.docs) blocked.add(String(d.data().blockerUid));
  return blocked;
}

export async function getMutedUidSet(uid: string | null): Promise<Set<string>> {
  const muted = new Set<string>();
  if (!uid || !isFirebaseAdminConfigured()) return muted;
  const db = getAdminDb();
  const snap = await db.collection("mutes").where("muterUid", "==", uid).get();
  for (const d of snap.docs) muted.add(String(d.data().mutedUid));
  return muted;
}

export async function getFollowedUidSet(uid: string | null): Promise<Set<string>> {
  const followed = new Set<string>();
  if (!uid || !isFirebaseAdminConfigured()) return followed;
  const db = getAdminDb();
  const snap = await db
    .collection("follows")
    .where("followerUid", "==", uid)
    .where("status", "==", "active")
    .get();
  for (const d of snap.docs) followed.add(String(d.data().followedUid));
  return followed;
}

export async function areBlocked(uidA: string, uidB: string): Promise<boolean> {
  if (!isFirebaseAdminConfigured()) return false;
  const db = getAdminDb();
  const [a, b] = await Promise.all([
    db.collection("blocks").doc(`${uidA}_${uidB}`).get(),
    db.collection("blocks").doc(`${uidB}_${uidA}`).get(),
  ]);
  return a.exists || b.exists;
}

export async function createNotification(
  targetUid: string,
  payload: {
    type: NotificationType;
    actorUid: string;
    refPath: string;
    snippet?: string;
  }
): Promise<void> {
  if (!isFirebaseAdminConfigured()) return;
  if (targetUid === payload.actorUid && payload.type !== "moderation") return;
  if (payload.type !== "moderation" && (await areBlocked(targetUid, payload.actorUid))) {
    return;
  }
  const db = getAdminDb();
  await db
    .collection("notifications")
    .doc(targetUid)
    .collection("items")
    .add({
      type: payload.type,
      actorUid: payload.actorUid,
      refPath: payload.refPath,
      snippet: payload.snippet ? payload.snippet.slice(0, 140) : "",
      readAt: null,
      createdAt: new Date().toISOString(),
    });
}

export async function flagItemForModeration(params: {
  targetPath: string;
  targetType: "post" | "comment" | "question" | "answer";
  reasons: string[];
  authorUid: string;
}): Promise<void> {
  if (!isFirebaseAdminConfigured()) return;
  const db = getAdminDb();
  await db.collection("reports").add({
    reporterUid: "system:spam-filter",
    targetPath: params.targetPath,
    targetType: params.targetType,
    reason: "spam",
    note: `Auto-flagged by spam filter (${params.reasons.join(", ")}) for author ${params.authorUid}`,
    status: "open",
    createdAt: new Date().toISOString(),
  });
}

export async function hydratePostsForViewer(
  posts: CommunityPost[],
  viewerUid: string | null
): Promise<CommunityPost[]> {
  if (posts.length === 0) return [];
  const db = getAdminDb();

  const authorUids = posts.map((p) => p.authorUid);
  const allParts: PartUsedRef[] = posts.flatMap((p) => p.partsUsed ?? []);

  const [authorsMap, followedSet] = await Promise.all([
    getAuthorSummaries(authorUids),
    viewerUid ? getFollowedUidSet(viewerUid) : Promise.resolve(new Set<string>()),
  ]);

  const resolvedAll =
    allParts.length > 0 ? await resolvePartsFromCatalogue(allParts) : [];
  const resolvedBySku = new Map<string, ResolvedPartUsed>();
  for (const rp of resolvedAll) {
    resolvedBySku.set(rp.sku, rp);
  }

  const likedSet = new Set<string>();
  const savedSet = new Set<string>();

  if (viewerUid && isFirebaseAdminConfigured()) {
    const [likeSnaps, saveSnaps] = await Promise.all([
      db.getAll(
        ...posts.map((p) => db.collection("posts").doc(p.id).collection("likes").doc(viewerUid))
      ),
      db.getAll(
        ...posts.map((p) => db.collection("saves").doc(viewerUid).collection("items").doc(p.id))
      ),
    ]);
    likeSnaps.forEach((s, i) => {
      if (s.exists) likedSet.add(posts[i]!.id);
    });
    saveSnaps.forEach((s, i) => {
      if (s.exists) savedSet.add(posts[i]!.id);
    });
  }

  return posts.map((post) => ({
    ...post,
    author: authorsMap.get(post.authorUid) ?? toPublicSummary(post.authorUid, null),
    resolvedParts: (post.partsUsed ?? []).map((p) => {
      const base = resolvedBySku.get(p.sku);
      if (!base) return { ...p, available: false };
      return { ...base, qty: p.qty, note: p.note };
    }),
    viewerLiked: likedSet.has(post.id),
    viewerSaved: savedSet.has(post.id),
    viewerFollowsAuthor: viewerUid ? followedSet.has(post.authorUid) : false,
  }));
}

export async function getInnovatorProfileByUid(
  uid: string
): Promise<InnovatorProfile | null> {
  if (!isFirebaseAdminConfigured()) return null;
  const db = getAdminDb();
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) return null;
  const data = snap.data() as Partial<InnovatorProfile>;
  if (!data.onboarded || !data.username) return null;
  return {
    uid,
    username: data.username,
    displayName: data.displayName || "Innovator",
    photoURL: data.photoURL ?? null,
    bio: data.bio ?? "",
    link: data.link ?? "",
    interests: Array.isArray(data.interests) ? data.interests : [],
    isPrivate: Boolean(data.isPrivate),
    isMinor: data.isMinor,
    hideLikeCounts: Boolean(data.hideLikeCounts),
    followersCount: Number(data.followersCount ?? 0),
    followingCount: Number(data.followingCount ?? 0),
    postsCount: Number(data.postsCount ?? 0),
    verifiedBuyer: Boolean(data.verifiedBuyer),
    badges: Array.isArray(data.badges) ? data.badges : [],
    isSuspended: Boolean(data.isSuspended),
    onboarded: Boolean(data.onboarded),
    createdAt: data.createdAt ?? new Date().toISOString(),
  };
}
