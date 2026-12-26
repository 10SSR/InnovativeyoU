import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";

export interface CreditGrant {
  id: string;
  amount: number;
  reason: string;
  createdAt: string;
}

export interface CreditSpend {
  id: string;
  amount: number;
  buildId: string;
  projectId: string;
  createdAt: string;
}

export interface CreditsLedgerDoc {
  uid: string;
  balance: number;
  grants: CreditGrant[];
  spends: CreditSpend[];
  updatedAt: string;
}

/**
 * Empty interface reserved for a future payment provider integration.
 * Per project scope: NO payments, cards, billing accounts, or checkout for credits are implemented yet.
 */
export interface StudioPaymentProvider {
  readonly providerName: string;
  createCreditTopUp?(uid: string, credits: number): Promise<never>;
  verifyTopUp?(referenceId: string): Promise<never>;
}

export async function getCreditsBalance(uid: string): Promise<CreditsLedgerDoc> {
  if (!isFirebaseAdminConfigured()) {
    return { uid, balance: 0, grants: [], spends: [], updatedAt: new Date().toISOString() };
  }
  const snap = await getAdminDb().collection("credits").doc(uid).get();
  if (!snap.exists) {
    return { uid, balance: 0, grants: [], spends: [], updatedAt: new Date().toISOString() };
  }
  return snap.data() as CreditsLedgerDoc;
}

export async function grantCredits(uid: string, amount: number, reason: string): Promise<CreditsLedgerDoc> {
  const db = getAdminDb();
  const ref = db.collection("credits").doc(uid);
  const now = new Date().toISOString();
  const grant: CreditGrant = {
    id: `g_${Date.now()}`,
    amount: Math.max(0, Math.floor(amount)),
    reason,
    createdAt: now,
  };

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current: CreditsLedgerDoc = snap.exists
      ? (snap.data() as CreditsLedgerDoc)
      : { uid, balance: 0, grants: [], spends: [], updatedAt: now };

    const updated: CreditsLedgerDoc = {
      uid,
      balance: current.balance + grant.amount,
      grants: [...current.grants.slice(-99), grant],
      spends: current.spends,
      updatedAt: now,
    };
    tx.set(ref, updated);
    return updated;
  });
}

export async function spendCreditsForBuild(
  uid: string,
  amount: number,
  projectId: string,
  buildId: string
): Promise<{ ok: boolean; balance: number }> {
  if (!isFirebaseAdminConfigured() || amount <= 0) {
    return { ok: true, balance: 0 };
  }
  const db = getAdminDb();
  const ref = db.collection("credits").doc(uid);
  const now = new Date().toISOString();

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current: CreditsLedgerDoc = snap.exists
      ? (snap.data() as CreditsLedgerDoc)
      : { uid, balance: 0, grants: [], spends: [], updatedAt: now };

    if (current.balance < amount) {
      return { ok: false, balance: current.balance };
    }

    const spend: CreditSpend = {
      id: `s_${Date.now()}`,
      amount,
      buildId,
      projectId,
      createdAt: now,
    };
    const updated: CreditsLedgerDoc = {
      uid,
      balance: current.balance - amount,
      grants: current.grants,
      spends: [...current.spends.slice(-99), spend],
      updatedAt: now,
    };
    tx.set(ref, updated);
    return { ok: true, balance: updated.balance };
  });
}
