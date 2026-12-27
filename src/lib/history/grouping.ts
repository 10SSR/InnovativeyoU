import type { HistoryGroupBuckets, HistoryItemMeta } from "./types";

function startOfLocalDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function getSortMs(item: HistoryItemMeta): number {
  const u = Date.parse(item.updatedAt);
  if (Number.isFinite(u)) return u;
  const l = Date.parse(item.lastOpenedAt);
  if (Number.isFinite(l)) return l;
  const c = Date.parse(item.createdAt);
  return Number.isFinite(c) ? c : 0;
}

export function groupHistoryItems(
  items: HistoryItemMeta[],
  nowMs = Date.now()
): HistoryGroupBuckets {
  const buckets: HistoryGroupBuckets = {
    pinned: [],
    today: [],
    yesterday: [],
    previous7Days: [],
    older: [],
    recentlyDeleted: [],
  };

  const todayStart = startOfLocalDay(nowMs);
  const yesterdayStart = todayStart - 86_400_000;
  const sevenDaysStart = todayStart - 6 * 86_400_000;

  const sorted = [...items].sort((a, b) => getSortMs(b) - getSortMs(a));

  for (const item of sorted) {
    if (item.deletedAt) {
      buckets.recentlyDeleted.push(item);
      continue;
    }
    if (item.pinned) {
      buckets.pinned.push(item);
      continue;
    }
    const ts = getSortMs(item);
    if (ts >= todayStart) {
      buckets.today.push(item);
    } else if (ts >= yesterdayStart) {
      buckets.yesterday.push(item);
    } else if (ts >= sevenDaysStart) {
      buckets.previous7Days.push(item);
    } else {
      buckets.older.push(item);
    }
  }

  buckets.recentlyDeleted.sort((a, b) => {
    const aMs = Date.parse(a.deletedAt ?? "") || 0;
    const bMs = Date.parse(b.deletedAt ?? "") || 0;
    return bMs - aMs;
  });

  return buckets;
}

export function formatRelativeTime(iso: string, nowMs = Date.now()): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;

  const todayStart = startOfLocalDay(nowMs);
  const yesterdayStart = todayStart - 86_400_000;
  if (ms >= yesterdayStart && ms < todayStart) return "Yesterday";

  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return new Date(ms).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

export function getDaysLeftUntilPurge(deletedAt: string, retentionDays = 30, nowMs = Date.now()): number {
  const deletedMs = Date.parse(deletedAt);
  if (!Number.isFinite(deletedMs)) return retentionDays;
  const elapsedDays = Math.floor((nowMs - deletedMs) / 86_400_000);
  return Math.max(0, retentionDays - elapsedDays);
}
