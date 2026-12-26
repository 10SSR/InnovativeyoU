/**
 * Lightweight deterministic 2D R-tree spatial index for PCB Studio.
 * Used for hit-testing, DRC neighborhood queries, and viewport culling.
 * Zero external dependencies.
 */

import { type BBox, bboxArea, bboxIntersects, bboxUnion } from "./geometry";

export interface SpatialItem<T = unknown> {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  id: string;
  data: T;
}

interface RTreeNode<T> {
  bbox: BBox;
  leaf: boolean;
  children: Array<RTreeNode<T>>;
  items: Array<SpatialItem<T>>;
}

const MAX_ENTRIES = 12;

function calcBBoxFromItems<T>(items: Array<SpatialItem<T>>): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const it of items) {
    if (it.minX < minX) minX = it.minX;
    if (it.minY < minY) minY = it.minY;
    if (it.maxX > maxX) maxX = it.maxX;
    if (it.maxY > maxY) maxY = it.maxY;
  }
  return { minX, minY, maxX, maxY };
}

function calcBBoxFromNodes<T>(nodes: Array<RTreeNode<T>>): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    if (n.bbox.minX < minX) minX = n.bbox.minX;
    if (n.bbox.minY < minY) minY = n.bbox.minY;
    if (n.bbox.maxX > maxX) maxX = n.bbox.maxX;
    if (n.bbox.maxY > maxY) maxY = n.bbox.maxY;
  }
  return { minX, minY, maxX, maxY };
}

export class RTree<T = unknown> {
  private root: RTreeNode<T> = {
    bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    leaf: true,
    children: [],
    items: [],
  };
  private count = 0;

  get size(): number {
    return this.count;
  }

  clear(): void {
    this.root = {
      bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
      leaf: true,
      children: [],
      items: [],
    };
    this.count = 0;
  }

  /** Fast STR-like bulk load (replaces current contents) */
  load(items: Array<SpatialItem<T>>): void {
    this.clear();
    if (items.length === 0) return;
    this.count = items.length;
    this.root = this.buildRecursive(items.slice(), 0, items.length - 1);
  }

  private buildRecursive(items: Array<SpatialItem<T>>, left: number, right: number): RTreeNode<T> {
    const n = right - left + 1;
    if (n <= MAX_ENTRIES) {
      const slice = items.slice(left, right + 1);
      return {
        bbox: calcBBoxFromItems(slice),
        leaf: true,
        children: [],
        items: slice,
      };
    }

    const slice = items.slice(left, right + 1);
    const box = calcBBoxFromItems(slice);
    const splitX = box.maxX - box.minX >= box.maxY - box.minY;
    slice.sort((a, b) =>
      splitX ? (a.minX + a.maxX) - (b.minX + b.maxX) : (a.minY + a.maxY) - (b.minY + b.maxY)
    );
    for (let i = 0; i < slice.length; i++) items[left + i] = slice[i]!;

    const mid = Math.floor((left + right) / 2);
    const c1 = this.buildRecursive(items, left, mid);
    const c2 = this.buildRecursive(items, mid + 1, right);
    return {
      bbox: bboxUnion(c1.bbox, c2.bbox),
      leaf: false,
      children: [c1, c2],
      items: [],
    };
  }

  insert(item: SpatialItem<T>): void {
    this.count++;
    if (this.count === 1) {
      this.root.items.push(item);
      this.root.bbox = { minX: item.minX, minY: item.minY, maxX: item.maxX, maxY: item.maxY };
      return;
    }
    const split = this.insertNode(this.root, item);
    if (split) {
      this.root = {
        bbox: bboxUnion(this.root.bbox, split.bbox),
        leaf: false,
        children: [this.root, split],
        items: [],
      };
    }
  }

  private insertNode(node: RTreeNode<T>, item: SpatialItem<T>): RTreeNode<T> | null {
    const itemBox: BBox = { minX: item.minX, minY: item.minY, maxX: item.maxX, maxY: item.maxY };
    node.bbox = bboxUnion(node.bbox, itemBox);
    if (node.leaf) {
      node.items.push(item);
      if (node.items.length > MAX_ENTRIES) {
        const sorted = node.items.slice();
        const splitX = node.bbox.maxX - node.bbox.minX >= node.bbox.maxY - node.bbox.minY;
        sorted.sort((a, b) =>
          splitX ? (a.minX + a.maxX) - (b.minX + b.maxX) : (a.minY + a.maxY) - (b.minY + b.maxY)
        );
        const mid = Math.ceil(sorted.length / 2);
        node.items = sorted.slice(0, mid);
        node.bbox = calcBBoxFromItems(node.items);
        const rightItems = sorted.slice(mid);
        return {
          bbox: calcBBoxFromItems(rightItems),
          leaf: true,
          children: [],
          items: rightItems,
        };
      }
      return null;
    }

    // Choose child with smallest area enlargement
    let bestIdx = 0;
    let bestEnlargement = Infinity;
    for (let i = 0; i < node.children.length; i++) {
      const c = node.children[i]!;
      const enlarged = bboxArea(bboxUnion(c.bbox, itemBox)) - bboxArea(c.bbox);
      if (enlarged < bestEnlargement) {
        bestEnlargement = enlarged;
        bestIdx = i;
      }
    }
    const split = this.insertNode(node.children[bestIdx]!, item);
    if (split) {
      node.children.push(split);
      if (node.children.length > MAX_ENTRIES) {
        const mid = Math.ceil(node.children.length / 2);
        const rightChildren = node.children.splice(mid);
        node.bbox = calcBBoxFromNodes(node.children);
        return {
          bbox: calcBBoxFromNodes(rightChildren),
          leaf: false,
          children: rightChildren,
          items: [],
        };
      }
    }
    return null;
  }

  search(bbox: BBox): Array<SpatialItem<T>> {
    const out: Array<SpatialItem<T>> = [];
    if (this.count === 0) return out;
    const stack: Array<RTreeNode<T>> = [this.root];
    while (stack.length > 0) {
      const node = stack.pop()!;
      if (!bboxIntersects(node.bbox, bbox)) continue;
      if (node.leaf) {
        for (const it of node.items) {
          if (bboxIntersects(it, bbox)) out.push(it);
        }
      } else {
        for (const c of node.children) {
          if (bboxIntersects(c.bbox, bbox)) stack.push(c);
        }
      }
    }
    return out;
  }
}
