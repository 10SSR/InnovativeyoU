export type PostType = "photo" | "project" | "buildlog" | "demo" | "teammate";
export type PostVisibility = "public" | "followers" | "group";
export type ModerationStatus = "live" | "hidden" | "removed" | "flagged";
export type FollowStatus = "active" | "pending";
export type QuestionStatus = "open" | "solved";
export type ReportStatus = "open" | "actioned" | "dismissed";

export interface PostMedia {
  url: string;
  kind: "image" | "video";
  alt: string;
  w?: number;
  h?: number;
  storagePath?: string;
}

export interface PartUsedRef {
  sku: string;
  qty: number;
  note?: string;
}

export interface ResolvedPartUsed extends PartUsedRef {
  available: boolean;
  productId?: string;
  slug?: string;
  name?: string;
  pricePaise?: number;
  mrpPaise?: number;
  gstRate?: number;
  imageUrl?: string | null;
  stockQty?: number;
}

export interface InnovatorProfile {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string | null;
  bio: string;
  link: string;
  interests: string[];
  isPrivate: boolean;
  isMinor?: boolean; // Never returned on public profile reads except to owner/admin
  hideLikeCounts: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  verifiedBuyer: boolean;
  badges: string[];
  isSuspended?: boolean;
  onboarded: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface PublicInnovatorSummary {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string | null;
  bio?: string;
  verifiedBuyer: boolean;
  badges: string[];
  isPrivate: boolean;
}

export interface CommunityPost {
  id: string;
  authorUid: string;
  author?: PublicInnovatorSummary | null;
  type: PostType;
  caption: string;
  media: PostMedia[];
  tags: string[];
  mentions?: string[];
  partsUsed: PartUsedRef[];
  resolvedParts?: ResolvedPartUsed[];
  groupId?: string | null;
  likesCount: number;
  commentsCount: number;
  savesCount: number;
  visibility: PostVisibility;
  status: ModerationStatus;
  createdAt: string;
  updatedAt?: string;
  // Viewer-specific flags (hydrated per request)
  viewerLiked?: boolean;
  viewerSaved?: boolean;
  viewerFollowsAuthor?: boolean;
  isDemo?: boolean;
}

export interface PostComment {
  id: string;
  postId: string;
  authorUid: string;
  author?: PublicInnovatorSummary | null;
  text: string;
  parentId: string | null;
  likesCount: number;
  status: ModerationStatus;
  createdAt: string;
}

export interface CommunityQuestion {
  id: string;
  authorUid: string;
  author?: PublicInnovatorSummary | null;
  title: string;
  body: string;
  media: PostMedia[];
  tags: string[];
  status: QuestionStatus;
  acceptedAnswerId: string | null;
  iuAnswerDraft: string | null;
  iuAnswerDraftAt?: string | null;
  answersCount?: number;
  moderationStatus?: ModerationStatus;
  createdAt: string;
  updatedAt?: string;
  isDemo?: boolean;
}

export interface QuestionAnswer {
  id: string;
  questionId: string;
  authorUid: string;
  author?: PublicInnovatorSummary | null;
  body: string;
  upvotes: number;
  viewerUpvoted?: boolean;
  isIU: false;
  status: ModerationStatus;
  createdAt: string;
}

export type NotificationType =
  | "like"
  | "comment"
  | "reply"
  | "follow"
  | "follow_request"
  | "follow_accepted"
  | "mention"
  | "answer"
  | "answer_accepted"
  | "moderation";

export interface CommunityNotification {
  id: string;
  type: NotificationType;
  actorUid: string;
  actor?: PublicInnovatorSummary | null;
  refPath: string;
  snippet?: string;
  readAt: string | null;
  createdAt: string;
}

export interface CommunityReport {
  id: string;
  reporterUid: string;
  reporterUsername?: string | null;
  targetPath: string;
  targetType?: "post" | "comment" | "profile" | "question" | "answer" | "message" | "story";
  reason: string;
  note: string;
  status: ReportStatus;
  actionTaken?: string | null;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  targetPreview?: {
    caption?: string;
    text?: string;
    title?: string;
    authorUid?: string;
    username?: string;
    status?: string;
  } | null;
}

export interface FollowRelationship {
  following: boolean;
  pending: boolean;
  followedBy: boolean;
  isFriends: boolean;
  blockedByViewer: boolean;
  mutedByViewer: boolean;
  restrictedByViewer: boolean;
}
