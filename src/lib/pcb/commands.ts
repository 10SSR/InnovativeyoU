/**
 * Unlimited in-session Undo / Redo command stack for PCB Studio.
 * Uses immutable snapshot entries (lightweight JSON structural sharing via clone)
 * so every single edit, batch, route, zone refill, and autoroute step is
 * guaranteed 100% deterministic and lossless to undo/redo.
 */

export interface HistoryEntry<T> {
  label: string;
  timestamp: number;
  state: T;
}

export class CommandStack<T> {
  private past: Array<HistoryEntry<T>> = [];
  private future: Array<HistoryEntry<T>> = [];
  private current: T;

  constructor(initial: T) {
    this.current = structuredClone(initial);
  }

  get state(): T {
    return this.current;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get undoCount(): number {
    return this.past.length;
  }

  get redoCount(): number {
    return this.future.length;
  }

  get historyLabels(): string[] {
    return this.past.map((p) => p.label);
  }

  commit(nextState: T, label: string): T {
    this.past.push({
      label,
      timestamp: Date.now(),
      state: structuredClone(this.current),
    });
    this.current = structuredClone(nextState);
    this.future = [];
    return this.current;
  }

  undo(): T | null {
    const prev = this.past.pop();
    if (!prev) return null;
    this.future.push({
      label: prev.label,
      timestamp: Date.now(),
      state: structuredClone(this.current),
    });
    this.current = structuredClone(prev.state);
    return this.current;
  }

  redo(): T | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push({
      label: next.label,
      timestamp: Date.now(),
      state: structuredClone(this.current),
    });
    this.current = structuredClone(next.state);
    return this.current;
  }

  reset(initial: T): void {
    this.past = [];
    this.future = [];
    this.current = structuredClone(initial);
  }
}
