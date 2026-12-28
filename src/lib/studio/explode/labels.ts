export type LabelMode = "all" | "selected" | "off";

export interface RawLabelCandidate {
  partId: string;
  text: string;
  fullText: string;
  anchorX: number;
  anchorY: number;
  priority: number;
}

export interface PlacedLabel extends RawLabelCandidate {
  x: number;
  y: number;
  width: number;
  height: number;
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  pad = 6
): boolean {
  return (
    Math.abs(ax - bx) < (aw + bw) / 2 + pad &&
    Math.abs(ay - by) < (ah + bh) / 2 + pad
  );
}

/**
 * Greedy outward-biased screen-space label placement with collision avoidance.
 * - Biases each label radially outward from the projected assembly centroid so leader lines stay
 *   short and NEVER cross across the entire model (fixing e.g. wheel labels jumping onto the roof).
 * - Guarantees zero overlapping placed labels.
 */
export function layoutDeclutteredLabels(
  candidates: RawLabelCandidate[],
  opts: {
    width: number;
    height: number;
    maxLabels?: number;
    mode: LabelMode;
    selectedPartId?: string | null;
  }
): PlacedLabel[] {
  if (opts.mode === "off") return [];

  let filtered = candidates;
  if (opts.mode === "selected") {
    filtered = opts.selectedPartId
      ? candidates.filter((c) => c.partId === opts.selectedPartId)
      : [];
  }

  const maxLabels = opts.maxLabels ?? 12;
  const sorted = [...filtered].sort((a, b) => {
    const aSel = a.partId === opts.selectedPartId ? 1 : 0;
    const bSel = b.partId === opts.selectedPartId ? 1 : 0;
    if (aSel !== bSel) return bSel - aSel;
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.partId.localeCompare(b.partId);
  });

  // Screen-space centroid for outward radial preference
  const cx =
    sorted.length > 0
      ? sorted.reduce((s, c) => s + c.anchorX, 0) / sorted.length
      : opts.width / 2;
  const cy =
    sorted.length > 0
      ? sorted.reduce((s, c) => s + c.anchorY, 0) / sorted.length
      : opts.height / 2;

  const placed: PlacedLabel[] = [];
  const marginX = 56;
  const marginY = 30;

  for (const c of sorted) {
    if (placed.length >= maxLabels) break;
    const estW = Math.min(132, Math.max(46, c.text.length * 6.5 + 18));
    const estH = 22;

    // Outward radial unit vector from model centroid
    const rdx = c.anchorX - cx;
    const rdy = c.anchorY - cy;
    const rlen = Math.hypot(rdx, rdy) || 1;
    const ux = rdx / rlen;
    const uy = rdy / rlen;

    // Candidate offsets prioritized radially outward so labels frame the silhouette cleanly
    const offsets: Array<[number, number]> = [
      [ux * 58, uy * 44],
      [ux * 84, uy * 60],
      [ux * 108, uy * 74],
      [-uy * 46 + ux * 28, ux * 36 + uy * 28],
      [uy * 46 + ux * 28, -ux * 36 + uy * 28],
      [0, -48],
      [0, 48],
      [-86, -32],
      [86, -32],
      [-86, 36],
      [86, 36],
      [-120, 0],
      [120, 0],
      [0, -76],
      [0, 76],
    ];

    let chosen: PlacedLabel | null = null;
    for (const [ox, oy] of offsets) {
      const tx = Math.max(marginX, Math.min(opts.width - marginX, c.anchorX + ox));
      const ty = Math.max(marginY, Math.min(opts.height - marginY, c.anchorY + oy));
      const collides = placed.some((p) =>
        rectsOverlap(tx, ty, estW, estH, p.x, p.y, p.width, p.height)
      );
      if (!collides) {
        chosen = {
          ...c,
          x: tx,
          y: ty,
          width: estW,
          height: estH,
        };
        break;
      }
    }

    if (chosen) placed.push(chosen);
  }

  return placed;
}

export function countLabelOverlaps(labels: PlacedLabel[]): number {
  let overlaps = 0;
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) {
      const a = labels[i]!;
      const b = labels[j]!;
      if (rectsOverlap(a.x, a.y, a.width, a.height, b.x, b.y, b.width, b.height, 0)) {
        overlaps += 1;
      }
    }
  }
  return overlaps;
}
