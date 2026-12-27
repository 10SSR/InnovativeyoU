import { describe, expect, it, beforeEach } from "vitest";
import { groupHistoryItems, formatRelativeTime, getDaysLeftUntilPurge } from "@/lib/history/grouping";
import { filterHistoryItems } from "@/lib/history/search";
import {
  checkHistoryLimit,
  isExpiredDeletedItem,
  sanitizeThumbnail,
  shouldIncomingWin,
  validatePayloadSize,
} from "@/lib/history/limits";
import {
  __resetMemoryHistoryStore,
  idbListItems,
  idbPutItem,
} from "@/lib/history/idb-store";
import {
  importGuestHistoryIntoUser,
  loadHistoryList,
  saveHistoryItem,
} from "@/lib/history/sync";
import {
  HISTORY_FULL_MESSAGE,
  HISTORY_MAX_ITEMS_GUEST,
  HISTORY_MAX_ITEMS_USER,
  HISTORY_MAX_PAYLOAD_BYTES,
  HISTORY_MAX_THUMBNAIL_BYTES,
  HISTORY_RETENTION_MS,
  type HistoryItemMeta,
} from "@/lib/history/types";

function makeItem(overrides: Partial<HistoryItemMeta> = {}): HistoryItemMeta {
  const now = new Date().toISOString();
  return {
    id: overrides.id ?? `id_${Math.random().toString(36).slice(2, 8)}`,
    tool: overrides.tool ?? "concept-studio",
    title: overrides.title ?? "Untitled",
    summary: overrides.summary ?? "",
    thumbnail: overrides.thumbnail ?? null,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    lastOpenedAt: overrides.lastOpenedAt ?? now,
    pinned: overrides.pinned ?? false,
    deletedAt: overrides.deletedAt ?? null,
    schemaVersion: overrides.schemaVersion ?? 1,
    payloadRef: overrides.payloadRef ?? "idb://guest/history/test",
    ...(overrides.pendingSync !== undefined ? { pendingSync: overrides.pendingSync } : {}),
  };
}

describe("Shared History — grouping & relative time", () => {
  it("groups items into Pinned, Today, Yesterday, Previous 7 days, Older, Recently deleted", () => {
    const now = new Date(2026, 11, 28, 15, 0, 0).getTime(); // Dec 28, 2026 15:00 local
    const today = new Date(2026, 11, 28, 10, 0, 0).toISOString();
    const yesterday = new Date(2026, 11, 27, 12, 0, 0).toISOString();
    const fourDaysAgo = new Date(2026, 11, 24, 12, 0, 0).toISOString();
    const twentyDaysAgo = new Date(2026, 11, 8, 12, 0, 0).toISOString();

    const buckets = groupHistoryItems(
      [
        makeItem({ id: "pin", pinned: true, updatedAt: twentyDaysAgo }),
        makeItem({ id: "td", updatedAt: today }),
        makeItem({ id: "yd", updatedAt: yesterday }),
        makeItem({ id: "p7", updatedAt: fourDaysAgo }),
        makeItem({ id: "old", updatedAt: twentyDaysAgo }),
        makeItem({ id: "del", updatedAt: today, deletedAt: today }),
      ],
      now
    );

    expect(buckets.pinned.map((i) => i.id)).toEqual(["pin"]);
    expect(buckets.today.map((i) => i.id)).toEqual(["td"]);
    expect(buckets.yesterday.map((i) => i.id)).toEqual(["yd"]);
    expect(buckets.previous7Days.map((i) => i.id)).toEqual(["p7"]);
    expect(buckets.older.map((i) => i.id)).toEqual(["old"]);
    expect(buckets.recentlyDeleted.map((i) => i.id)).toEqual(["del"]);
  });

  it("formats relative times and 30-day purge countdown", () => {
    const now = new Date(2026, 11, 28, 15, 0, 0).getTime();
    expect(formatRelativeTime(new Date(now - 20_000).toISOString(), now)).toBe("Just now");
    expect(formatRelativeTime(new Date(now - 5 * 60_000).toISOString(), now)).toBe("5m ago");
    expect(formatRelativeTime(new Date(now - 3 * 3_600_000).toISOString(), now)).toBe("3h ago");
    expect(getDaysLeftUntilPurge(new Date(now - 5 * 86_400_000).toISOString(), 30, now)).toBe(25);
  });
});

describe("Shared History — typo-tolerant search", () => {
  const items = [
    makeItem({ id: "1", title: "Bionic Hand v1", summary: "5 articulated fingers with micro servos" }),
    makeItem({ id: "2", title: "Quadcopter Drone", summary: "True-X carbon frame 220mm" }),
    makeItem({ id: "3", title: "Batmobile RC Car", summary: "Low-slung dark hero chassis" }),
  ];

  it("finds items with misspelled queries across title and summary", () => {
    expect(filterHistoryItems(items, "binoic hnd").map((i) => i.id)).toContain("1");
    expect(filterHistoryItems(items, "qaudcopter").map((i) => i.id)).toContain("2");
    expect(filterHistoryItems(items, "ultrsonic")).toEqual([]);
    expect(filterHistoryItems(items, "articulatd").map((i) => i.id)).toContain("1");
  });

  it("returns all items on empty query", () => {
    expect(filterHistoryItems(items, "   ")).toHaveLength(3);
  });
});

describe("Shared History — limits, thumbnails, payload size, LWW & expiry", () => {
  it("enforces 200 user limit and shows honest full message", () => {
    const fullList = Array.from({ length: HISTORY_MAX_ITEMS_USER }, (_, idx) =>
      makeItem({ id: `u_${idx}` })
    );
    const blocked = checkHistoryLimit({
      items: fullList,
      scope: "user:alice",
      itemId: "u_new",
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.message).toBe(HISTORY_FULL_MESSAGE);

    // Updating an existing item is still allowed when full
    const updateAllowed = checkHistoryLimit({
      items: fullList,
      scope: "user:alice",
      itemId: "u_0",
    });
    expect(updateAllowed.allowed).toBe(true);
  });

  it("enforces 10 guest limit", () => {
    const fullGuest = Array.from({ length: HISTORY_MAX_ITEMS_GUEST }, (_, idx) =>
      makeItem({ id: `g_${idx}` })
    );
    expect(
      checkHistoryLimit({ items: fullGuest, scope: "guest", itemId: "g_new" }).allowed
    ).toBe(false);
  });

  it("caps thumbnails at 40 KB and rejects non-image URLs", () => {
    const small = "data:image/svg+xml;utf8,<svg></svg>";
    expect(sanitizeThumbnail(small)).toBe(small);
    expect(sanitizeThumbnail("https://evil.example/img.png")).toBeNull();
    const oversized = `data:image/png;base64,${"A".repeat(HISTORY_MAX_THUMBNAIL_BYTES + 100)}`;
    expect(sanitizeThumbnail(oversized)).toBeNull();
  });

  it("rejects payloads over 1 MB", () => {
    expect(validatePayloadSize({ hello: "world" }).ok).toBe(true);
    const huge = { blob: "x".repeat(HISTORY_MAX_PAYLOAD_BYTES + 50) };
    const check = validatePayloadSize(huge);
    expect(check.ok).toBe(false);
    expect(check.message).toContain("1 MB");
  });

  it("applies last-write-wins using updatedAt and detects 30-day expired deletions", () => {
    const older = makeItem({ id: "x", updatedAt: "2026-12-27T10:00:00.000Z" });
    const newer = makeItem({ id: "x", updatedAt: "2026-12-27T12:00:00.000Z" });
    expect(shouldIncomingWin(older, newer)).toBe(true);
    expect(shouldIncomingWin(newer, older)).toBe(false);

    const now = Date.now();
    const expired = makeItem({
      deletedAt: new Date(now - HISTORY_RETENTION_MS - 1000).toISOString(),
    });
    const freshDel = makeItem({
      deletedAt: new Date(now - 2 * 86_400_000).toISOString(),
    });
    expect(isExpiredDeletedItem(expired, now)).toBe(true);
    expect(isExpiredDeletedItem(freshDel, now)).toBe(false);
  });
});

describe("Shared History — guest storage, limit stop, and one-time account import", () => {
  beforeEach(() => {
    __resetMemoryHistoryStore();
  });

  it("saves guest items, enforces guest limit, and imports once without duplicates on sign-in", async () => {
    for (let i = 0; i < 10; i++) {
      const res = await saveHistoryItem({
        scope: "guest",
        id: `guest_${i}`,
        tool: "concept-studio",
        title: `Guest Design ${i}`,
        summary: "Test",
        schemaVersion: 1,
        payload: { idx: i },
      });
      expect(res.ok).toBe(true);
    }

    const overflow = await saveHistoryItem({
      scope: "guest",
      id: "guest_10",
      tool: "concept-studio",
      title: "Overflow",
      summary: "Should fail cleanly",
      schemaVersion: 1,
      payload: { idx: 10 },
    });
    expect(overflow.ok).toBe(false);
    expect(overflow.reason).toBe("full");

    // First import moves all 10 to user:alice and clears guest
    const firstImport = await importGuestHistoryIntoUser("alice");
    expect(firstImport.importedCount).toBe(10);
    expect((await idbListItems("guest")).length).toBe(0);
    expect((await idbListItems("user:alice")).length).toBe(10);

    // Re-adding one duplicate guest item and importing again does NOT duplicate
    await idbPutItem(
      "guest",
      makeItem({ id: "guest_0", title: "Guest Design 0" }),
      { schemaVersion: 1, updatedAt: new Date().toISOString(), data: { idx: 0 } }
    );
    const secondImport = await importGuestHistoryIntoUser("alice");
    expect(secondImport.importedCount).toBe(0);
    expect((await idbListItems("user:alice")).length).toBe(10);

    // User B cannot see User A's local items
    const bobList = await loadHistoryList("user:bob");
    expect(bobList.items).toHaveLength(0);
  });

  it("fills signed-in scope to 200 items, refuses 201st honestly, and loses nothing", async () => {
    for (let i = 0; i < HISTORY_MAX_ITEMS_USER; i++) {
      await idbPutItem(
        "user:limituser",
        makeItem({ id: `lim_${i}`, title: `Design ${i}` }),
        { schemaVersion: 1, updatedAt: new Date().toISOString(), data: { idx: i } }
      );
    }
    const overflow = await saveHistoryItem({
      scope: "user:limituser",
      id: "lim_200",
      tool: "concept-studio",
      title: "Design 200",
      summary: "Over limit",
      schemaVersion: 1,
      payload: { idx: 200 },
    });
    expect(overflow.ok).toBe(false);
    expect(overflow.reason).toBe("full");
    expect(overflow.message).toBe(HISTORY_FULL_MESSAGE);
    const remaining = await idbListItems("user:limituser");
    expect(remaining).toHaveLength(HISTORY_MAX_ITEMS_USER);
  });

  it("keeps items saved offline in local scope with pendingSync so nothing is lost", async () => {
    await idbPutItem(
      "user:offlineuser",
      makeItem({ id: "off_1", title: "Offline Rover", pendingSync: true }),
      { schemaVersion: 1, updatedAt: new Date().toISOString(), data: { v: 1 } }
    );
    const loaded = await loadHistoryList("user:offlineuser");
    expect(loaded.items.map((i) => i.id)).toContain("off_1");
    expect(loaded.items[0]?.pendingSync).toBe(true);
  });
});
