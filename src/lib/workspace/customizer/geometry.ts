import type { WorkspaceWidgetInstance } from "./types";

export interface ViewportBounds {
  width: number;
  height: number;
}

export function snapToGrid(value: number, gridSize: number, enabled: boolean): number {
  if (!enabled || gridSize <= 1) return Math.round(value);
  return Math.round(value / gridSize) * gridSize;
}

export function clampWidgetToViewport(
  widget: WorkspaceWidgetInstance,
  viewport: ViewportBounds,
  minW = 220,
  minH = 120
): WorkspaceWidgetInstance {
  const maxW = Math.max(minW, viewport.width - 16);
  const maxH = Math.max(minH, viewport.height - 16);
  const w = Math.min(maxW, Math.max(minW, widget.w));
  const h = Math.min(maxH, Math.max(minH, widget.h));
  const x = Math.min(Math.max(8, widget.x), Math.max(8, viewport.width - w - 8));
  const y = Math.min(Math.max(8, widget.y), Math.max(8, viewport.height - h - 8));
  return { ...widget, x, y, w, h };
}

export function clampLayoutToViewport(
  widgets: WorkspaceWidgetInstance[],
  viewport: ViewportBounds
): WorkspaceWidgetInstance[] {
  return widgets.map((w) => clampWidgetToViewport(w, viewport));
}

export function bringAllWindowsBack(
  widgets: WorkspaceWidgetInstance[],
  viewport: ViewportBounds
): WorkspaceWidgetInstance[] {
  return widgets.map((w, idx) => {
    const clamped = clampWidgetToViewport({ ...w, hidden: false, minimized: false }, viewport);
    return {
      ...clamped,
      z: idx + 1,
    };
  });
}
