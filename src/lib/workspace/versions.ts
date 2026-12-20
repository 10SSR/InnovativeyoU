export interface VersionBomEntry {
  key: string;
  name: string;
  qty: number;
  role?: string | null;
}

export interface VersionConnectionEntry {
  key: string;
  fromPart: string;
  fromPin: string;
  toPart: string;
  toPin: string;
  role?: string | null;
}

export interface ProjectVersionSnapshot {
  id: string;
  label: string;
  createdAt: string;
  bom: VersionBomEntry[];
  connections: VersionConnectionEntry[];
}

export interface VersionDiff {
  bomAdded: VersionBomEntry[];
  bomRemoved: VersionBomEntry[];
  bomChanged: { key: string; name: string; fromQty: number; toQty: number }[];
  connectionsAdded: VersionConnectionEntry[];
  connectionsRemoved: VersionConnectionEntry[];
}

export function diffVersions(
  older: ProjectVersionSnapshot,
  newer: ProjectVersionSnapshot
): VersionDiff {
  const oldBom = new Map(older.bom.map((b) => [b.key, b]));
  const newBom = new Map(newer.bom.map((b) => [b.key, b]));

  const bomAdded: VersionBomEntry[] = [];
  const bomRemoved: VersionBomEntry[] = [];
  const bomChanged: { key: string; name: string; fromQty: number; toQty: number }[] = [];

  for (const [key, item] of newBom) {
    const prev = oldBom.get(key);
    if (!prev) {
      bomAdded.push(item);
    } else if (prev.qty !== item.qty) {
      bomChanged.push({ key, name: item.name, fromQty: prev.qty, toQty: item.qty });
    }
  }
  for (const [key, item] of oldBom) {
    if (!newBom.has(key)) {
      bomRemoved.push(item);
    }
  }

  const oldConns = new Map(older.connections.map((c) => [c.key, c]));
  const newConns = new Map(newer.connections.map((c) => [c.key, c]));

  const connectionsAdded: VersionConnectionEntry[] = [];
  const connectionsRemoved: VersionConnectionEntry[] = [];

  for (const [key, c] of newConns) {
    if (!oldConns.has(key)) connectionsAdded.push(c);
  }
  for (const [key, c] of oldConns) {
    if (!newConns.has(key)) connectionsRemoved.push(c);
  }

  return {
    bomAdded,
    bomRemoved,
    bomChanged,
    connectionsAdded,
    connectionsRemoved,
  };
}
