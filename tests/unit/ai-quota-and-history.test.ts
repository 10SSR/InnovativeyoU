import { describe, it, expect, vi, beforeEach } from "vitest";
import { FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";

// Mock server-only so tests can import server modules in Vitest
vi.mock("server-only", () => ({}));

// Mock security rate-limit to focus on Firestore quota/history behavior
vi.mock("@/lib/security/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => true),
  getClientIp: vi.fn(() => "203.0.113.42"),
}));

import { AI_LIMITS_DEFAULTS, getAiLimitsConfig } from "@/lib/ai/limits.config";
import { hashClientIp } from "@/lib/ai/guest-identity";
import {
  checkAiAccessAndIncrement,
  isGuestQuotaExhausted,
  refundAiUsage,
} from "@/lib/ai/rate-limit";
import {
  appendConversationTurn,
  buildGeminiContents,
  deleteConversation,
  getConversationWithMessages,
  listConversations,
  migrateGuestConversationsToUser,
  renameConversation,
} from "@/lib/ai/conversations";

/**
 * Lightweight in-memory Firestore mock supporting collections, subcollections,
 * transactions, batches, FieldValue.increment, FieldValue.delete, where, and orderBy.
 */
function createInMemoryFirestore() {
  const store = new Map<string, Record<string, unknown>>();
  let autoId = 0;

  function applyFieldValues(
    existing: Record<string, unknown> | undefined,
    patch: Record<string, unknown>
  ): Record<string, unknown> {
    const base = { ...(existing ?? {}) };
    for (const [k, v] of Object.entries(patch)) {
      if (v && typeof v === "object" && v.constructor?.name === "DeleteTransform") {
        delete base[k];
      } else if (
        v &&
        typeof v === "object" &&
        v.constructor?.name === "NumericIncrementTransform"
      ) {
        const operand = Number((v as { operand?: number }).operand ?? 0);
        base[k] = Number(base[k] ?? 0) + operand;
      } else if (v === FieldValue.delete()) {
        delete base[k];
      } else {
        base[k] = v;
      }
    }
    return base;
  }

  function makeDocRef(path: string): FirebaseFirestore.DocumentReference {
    const id = path.split("/").pop()!;
    return {
      id,
      path,
      collection: (sub: string) => makeCollectionRef(`${path}/${sub}`),
      get: async () => {
        const data = store.get(path);
        return {
          id,
          exists: data !== undefined,
          ref: makeDocRef(path),
          data: () => (data ? { ...data } : undefined),
        };
      },
      set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => {
        const next = opts?.merge
          ? applyFieldValues(store.get(path), data)
          : applyFieldValues(undefined, data);
        store.set(path, next);
      },
      update: async (data: Record<string, unknown>) => {
        const existing = store.get(path);
        if (!existing) throw new Error(`Doc not found: ${path}`);
        store.set(path, applyFieldValues(existing, data));
      },
      delete: async () => {
        store.delete(path);
      },
    } as unknown as FirebaseFirestore.DocumentReference;
  }

  function makeQuery(
    prefix: string,
    filters: Array<{ field: string; value: unknown }> = [],
    orderField?: string,
    orderDir: "asc" | "desc" = "asc",
    limitNum?: number
  ) {
    return {
      where: (field: string, _op: string, value: unknown) =>
        makeQuery(prefix, [...filters, { field, value }], orderField, orderDir, limitNum),
      orderBy: (field: string, dir: "asc" | "desc" = "asc") =>
        makeQuery(prefix, filters, field, dir, limitNum),
      limit: (n: number) => makeQuery(prefix, filters, orderField, orderDir, n),
      get: async () => {
        const docs: Array<{
          id: string;
          exists: boolean;
          ref: FirebaseFirestore.DocumentReference;
          data: () => Record<string, unknown>;
        }> = [];
        for (const [k, v] of store.entries()) {
          if (!k.startsWith(`${prefix}/`)) continue;
          const rest = k.slice(prefix.length + 1);
          if (rest.includes("/")) continue; // direct children only
          const matches = filters.every((f) => v[f.field] === f.value);
          if (!matches) continue;
          docs.push({
            id: rest,
            exists: true,
            ref: makeDocRef(k),
            data: () => ({ ...v }),
          });
        }
        if (orderField) {
          docs.sort((a, b) => {
            const av = a.data()[orderField];
            const bv = b.data()[orderField];
            const am = av instanceof Timestamp ? av.toMillis() : Number(av ?? 0);
            const bm = bv instanceof Timestamp ? bv.toMillis() : Number(bv ?? 0);
            return orderDir === "desc" ? bm - am : am - bm;
          });
        }
        const sliced = limitNum !== undefined ? docs.slice(0, limitNum) : docs;
        return { docs: sliced, empty: sliced.length === 0 };
      },
    };
  }

  function makeCollectionRef(prefix: string): FirebaseFirestore.CollectionReference {
    return {
      doc: (id?: string) => makeDocRef(`${prefix}/${id ?? `auto_${++autoId}`}`),
      where: (field: string, op: string, value: unknown) =>
        makeQuery(prefix).where(field, op, value),
      orderBy: (field: string, dir?: "asc" | "desc") => makeQuery(prefix).orderBy(field, dir),
      get: () => makeQuery(prefix).get(),
    } as unknown as FirebaseFirestore.CollectionReference;
  }

  const db = {
    collection: (name: string) => makeCollectionRef(name),
    runTransaction: async <T>(
      fn: (tx: {
        get: (ref: FirebaseFirestore.DocumentReference) => Promise<unknown>;
        set: (
          ref: FirebaseFirestore.DocumentReference,
          data: Record<string, unknown>,
          opts?: { merge?: boolean }
        ) => void;
        update: (ref: FirebaseFirestore.DocumentReference, data: Record<string, unknown>) => void;
      }) => Promise<T>
    ) => {
      const tx = {
        get: (ref: FirebaseFirestore.DocumentReference) => ref.get(),
        set: (
          ref: FirebaseFirestore.DocumentReference,
          data: Record<string, unknown>,
          opts?: { merge?: boolean }
        ) => {
          void (opts ? ref.set(data, opts) : ref.set(data));
        },
        update: (ref: FirebaseFirestore.DocumentReference, data: Record<string, unknown>) => {
          void ref.update(data);
        },
      };
      return fn(tx);
    },
    batch: () => {
      const ops: Array<() => Promise<void>> = [];
      return {
        set: (ref: FirebaseFirestore.DocumentReference, data: Record<string, unknown>) => {
          ops.push(() => ref.set(data).then(() => undefined));
        },
        update: (ref: FirebaseFirestore.DocumentReference, data: Record<string, unknown>) => {
          ops.push(() => ref.update(data).then(() => undefined));
        },
        delete: (ref: FirebaseFirestore.DocumentReference) => {
          ops.push(() => ref.delete().then(() => undefined));
        },
        commit: async () => {
          for (const op of ops) await op();
        },
      };
    },
  };

  return { db: db as unknown as Firestore, store };
}

describe("AI Quota, Safety, and Chat History", () => {
  beforeEach(() => {
    delete process.env.AI_GUEST_MESSAGE_LIMIT;
    delete process.env.AI_GUEST_IP_MULTIPLIER;
    delete process.env.AI_GUEST_IP_MESSAGE_LIMIT;
    delete process.env.AI_USER_DAILY_SAFETY_CAP;
  });

  it("uses central config defaults and supports env overrides", () => {
    expect(AI_LIMITS_DEFAULTS.GUEST_MESSAGE_LIMIT).toBe(5);
    expect(AI_LIMITS_DEFAULTS.GUEST_IP_MULTIPLIER).toBe(4);
    expect(AI_LIMITS_DEFAULTS.GUEST_IP_MESSAGE_LIMIT).toBe(20);
    expect(AI_LIMITS_DEFAULTS.GUEST_RETENTION_DAYS).toBe(7);
    expect(AI_LIMITS_DEFAULTS.USER_DAILY_SAFETY_CAP).toBe(500);

    process.env.AI_GUEST_MESSAGE_LIMIT = "7";
    process.env.AI_GUEST_IP_MULTIPLIER = "3";
    const cfg = getAiLimitsConfig();
    expect(cfg.GUEST_MESSAGE_LIMIT).toBe(7);
    expect(cfg.GUEST_IP_MULTIPLIER).toBe(3);
    expect(cfg.GUEST_IP_MESSAGE_LIMIT).toBe(21);
  });

  it("enforces guest lifetime quota of 5 and blocks 6th without exposing numbers", async () => {
    const { db } = createInMemoryFirestore();

    for (let i = 0; i < 5; i++) {
      const res = await checkAiAccessAndIncrement({
        userId: null,
        guestId: "guest-cookie-1",
        ip: "203.0.113.10",
        dbOverride: db,
      });
      expect(res.allowed).toBe(true);
    }

    expect(
      await isGuestQuotaExhausted({
        guestId: "guest-cookie-1",
        ip: "203.0.113.10",
        dbOverride: db,
      })
    ).toBe(true);

    const blocked = await checkAiAccessAndIncrement({
      userId: null,
      guestId: "guest-cookie-1",
      ip: "203.0.113.10",
      dbOverride: db,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe("guest_quota_exhausted");
    expect(JSON.stringify(blocked)).not.toMatch(/\d/);
  });

  it("does not consume a guest message when a request fails and is refunded", async () => {
    const { db } = createInMemoryFirestore();

    for (let i = 0; i < 4; i++) {
      const res = await checkAiAccessAndIncrement({
        userId: null,
        guestId: "guest-refund-1",
        ip: "203.0.113.11",
        dbOverride: db,
      });
      expect(res.allowed).toBe(true);
    }

    // 5th attempt fails (e.g. Gemini error) -> refunded
    const fifthAttempt = await checkAiAccessAndIncrement({
      userId: null,
      guestId: "guest-refund-1",
      ip: "203.0.113.11",
      dbOverride: db,
    });
    expect(fifthAttempt.allowed).toBe(true);

    await refundAiUsage({
      userId: null,
      guestId: "guest-refund-1",
      ip: "203.0.113.11",
      dbOverride: db,
    });

    // Guest can still send their 5th successful message
    const retryFifth = await checkAiAccessAndIncrement({
      userId: null,
      guestId: "guest-refund-1",
      ip: "203.0.113.11",
      dbOverride: db,
    });
    expect(retryFifth.allowed).toBe(true);

    // 6th message is now blocked
    const sixth = await checkAiAccessAndIncrement({
      userId: null,
      guestId: "guest-refund-1",
      ip: "203.0.113.11",
      dbOverride: db,
    });
    expect(sixth.allowed).toBe(false);
    expect(sixth.reason).toBe("guest_quota_exhausted");
  });

  it("persists salted SHA-256 IP counter when guest clears cookies and never stores raw IP", async () => {
    const { db, store } = createInMemoryFirestore();
    process.env.AI_GUEST_MESSAGE_LIMIT = "5";
    process.env.AI_GUEST_IP_MESSAGE_LIMIT = "4";

    const rawIp = "198.51.100.77";
    const hashed = hashClientIp(rawIp);

    for (let i = 0; i < 4; i++) {
      const res = await checkAiAccessAndIncrement({
        userId: null,
        guestId: `cleared-cookie-${i}`,
        ip: rawIp,
        dbOverride: db,
      });
      expect(res.allowed).toBe(true);
    }

    // Even with a brand new cookie, the IP secondary counter blocks
    const blocked = await checkAiAccessAndIncrement({
      userId: null,
      guestId: "brand-new-cookie-99",
      ip: rawIp,
      dbOverride: db,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe("guest_quota_exhausted");
    expect(
      await isGuestQuotaExhausted({
        guestId: "brand-new-cookie-99",
        ip: rawIp,
        dbOverride: db,
      })
    ).toBe(true);

    // Verify raw IP is never stored anywhere in Firestore
    const serializedStore = JSON.stringify(Array.from(store.entries()));
    expect(serializedStore).not.toContain(rawIp);
    expect(serializedStore).toContain(hashed);
  });

  it("signed-up users bypass guest quota and only hit hidden safety cap", async () => {
    const { db } = createInMemoryFirestore();
    process.env.AI_GUEST_MESSAGE_LIMIT = "2";
    process.env.AI_USER_DAILY_SAFETY_CAP = "5";

    for (let i = 0; i < 5; i++) {
      const res = await checkAiAccessAndIncrement({
        userId: "user-abc",
        guestId: null,
        ip: "198.51.100.77",
        dbOverride: db,
      });
      expect(res.allowed).toBe(true);
    }

    const throttled = await checkAiAccessAndIncrement({
      userId: "user-abc",
      guestId: null,
      ip: "198.51.100.77",
      dbOverride: db,
    });
    expect(throttled.allowed).toBe(false);
    expect(throttled.reason).toBe("safety_throttled");
  });

  it("persists guest chat across reloads and expires it after 7 days", async () => {
    const { db } = createInMemoryFirestore();
    const t0 = Date.UTC(2026, 0, 1, 12, 0, 0);
    const guestOwner = { ownerType: "guest" as const, ownerId: "guest-123" };

    const convId = await appendConversationTurn(guestOwner, {
      userMessage: "How do I wire HC-SR04 to ESP32?",
      modelMessage: "Use a voltage divider on ECHO.",
      dbOverride: db,
      nowMs: t0,
    });
    expect(convId).toBeTruthy();

    // Reload within 7 days
    const listBefore = await listConversations(guestOwner, {
      dbOverride: db,
      nowMs: t0 + 6 * 24 * 60 * 60 * 1000,
    });
    expect(listBefore).toHaveLength(1);
    expect(listBefore[0]!.id).toBe(convId);

    const loadedBefore = await getConversationWithMessages(guestOwner, convId!, {
      dbOverride: db,
      nowMs: t0 + 6 * 24 * 60 * 60 * 1000,
    });
    expect(loadedBefore?.messages).toHaveLength(2);

    // Simulate 7 days + 1 second passing -> expired!
    const after7Days = t0 + 7 * 24 * 60 * 60 * 1000 + 1000;
    const listAfter = await listConversations(guestOwner, {
      dbOverride: db,
      nowMs: after7Days,
    });
    expect(listAfter).toHaveLength(0);

    const loadedAfter = await getConversationWithMessages(guestOwner, convId!, {
      dbOverride: db,
      nowMs: after7Days,
    });
    expect(loadedAfter).toBeNull();
  });

  it("migrates all 5 guest messages to user permanently and prevents double-migration or hijacking", async () => {
    const { db, store } = createInMemoryFirestore();
    const t0 = Date.UTC(2026, 0, 1, 12, 0, 0);
    const guestOwner = { ownerType: "guest" as const, ownerId: "guest-xyz" };

    let convId: string | null = null;
    for (let i = 1; i <= 5; i++) {
      convId = await appendConversationTurn(guestOwner, {
        conversationId: convId,
        userMessage: `Guest question ${i}`,
        modelMessage: `Model answer ${i}`,
        dbOverride: db,
        nowMs: t0 + i * 100,
      });
    }
    expect(convId).toBeTruthy();

    // Migrate to user-1
    const first = await migrateGuestConversationsToUser("guest-xyz", "user-1", {
      dbOverride: db,
      nowMs: t0 + 1000,
    });
    expect(first).toEqual({ migratedCount: 1, alreadyMigrated: false, conflict: false });

    // Double-migration by same user is a safe no-op
    const second = await migrateGuestConversationsToUser("guest-xyz", "user-1", {
      dbOverride: db,
      nowMs: t0 + 2000,
    });
    expect(second).toEqual({ migratedCount: 0, alreadyMigrated: true, conflict: false });

    // Another user trying to claim the same guest ID is blocked
    const hijack = await migrateGuestConversationsToUser("guest-xyz", "user-2", {
      dbOverride: db,
      nowMs: t0 + 3000,
    });
    expect(hijack).toEqual({ migratedCount: 0, alreadyMigrated: false, conflict: true });

    // Verify expiresAt was removed and conversation survives past 7 days
    const rawConv = store.get(`ai_conversations/${convId}`);
    expect(rawConv?.ownerType).toBe("user");
    expect(rawConv?.ownerId).toBe("user-1");
    expect(rawConv?.expiresAt).toBeUndefined();

    const loadedAfter30Days = await getConversationWithMessages(
      { ownerType: "user", ownerId: "user-1" },
      convId!,
      { dbOverride: db, nowMs: t0 + 30 * 24 * 60 * 60 * 1000 }
    );
    expect(loadedAfter30Days?.messages).toHaveLength(10);
  });

  it("prevents users from reading, renaming, deleting, or appending to another user's conversation", async () => {
    const { db } = createInMemoryFirestore();
    const user1 = { ownerType: "user" as const, ownerId: "user-1" };
    const user2 = { ownerType: "user" as const, ownerId: "user-2" };

    const convId = await appendConversationTurn(user1, {
      userMessage: "Private robot BOM",
      modelMessage: "Here is your BOM.",
      dbOverride: db,
    });

    expect(await getConversationWithMessages(user2, convId!, { dbOverride: db })).toBeNull();
    expect(await renameConversation(user2, convId!, "Hacked", { dbOverride: db })).toBe(false);
    expect(await deleteConversation(user2, convId!, { dbOverride: db })).toBe(false);
    await expect(
      appendConversationTurn(user2, {
        conversationId: convId,
        userMessage: "Inject",
        modelMessage: "Injected",
        dbOverride: db,
      })
    ).rejects.toThrow("Forbidden");
  });

  it("trims Gemini history to token budget, excludes errors, and always ends with user turn", () => {
    const contents = buildGeminiContents(
      [
        { role: "user", content: "Old question 1" },
        { role: "assistant", content: "Old answer 1" },
        { role: "user", content: "Question with error" },
        { role: "assistant", content: "AI request failed" },
        { role: "user", content: "Recent question" },
        { role: "model", content: "Recent answer" },
      ],
      "Follow up question",
      500
    );

    expect(contents[contents.length - 1]).toEqual({
      role: "user",
      parts: [{ text: "Follow up question" }],
    });
    expect(JSON.stringify(contents)).not.toContain("AI request failed");
    expect(contents[0]?.role).toBe("user");
  });
});
