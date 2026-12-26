import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import type { ReliabilityErrorCategory } from "./errors";

export type ChatJobStatus = "running" | "completed" | "blocked" | "failed";

export interface ChatJobRecord {
  jobId: string;
  userId: string | null;
  tier: number;
  stage: string;
  status: ChatJobStatus;
  completedStages: string[];
  stageTimingsMs: Record<string, number>;
  errorCategory?: ReliabilityErrorCategory | null;
  referenceId?: string | null;
  pdfTier?: "A" | "B" | "C" | "D" | null;
  createdAt: string;
  updatedAt: string;
}

export async function saveChatJobCheckpoint(job: ChatJobRecord): Promise<void> {
  if (!isFirebaseAdminConfigured()) return;
  try {
    const db = getAdminDb();
    await db
      .collection("chatJobs")
      .doc(job.jobId)
      .set(JSON.parse(JSON.stringify(job)), { merge: true });
  } catch {
    // Non-blocking checkpoint persistence
  }
}

export async function loadChatJobCheckpoint(jobId: string): Promise<ChatJobRecord | null> {
  if (!isFirebaseAdminConfigured()) return null;
  try {
    const snap = await getAdminDb().collection("chatJobs").doc(jobId).get();
    if (!snap.exists) return null;
    return snap.data() as ChatJobRecord;
  } catch {
    return null;
  }
}
