"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ResizeDirection = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";

export interface PanelSize {
  width: number;
  height: number;
}

export interface UseResizablePanelOptions {
  min: PanelSize;
  defaultSize: PanelSize;
  /** Margin from viewport edges in px (default 16). */
  maxMargin?: number;
  /** Extra bottom offset when anchored above a launcher button (default 0). */
  bottomOffset?: number;
  storageKey: string;
  /** Disable resizing (e.g. on mobile < 640px or when maximized). */
  disabled?: boolean;
}

interface StoredPanelState {
  width: number;
  height: number;
  maximized: boolean;
}

function readStoredState(storageKey: string): Partial<StoredPanelState> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Record<string, unknown>;
    const result: Partial<StoredPanelState> = {};
    if (typeof obj.width === "number" && Number.isFinite(obj.width)) {
      result.width = obj.width;
    }
    if (typeof obj.height === "number" && Number.isFinite(obj.height)) {
      result.height = obj.height;
    }
    if (typeof obj.maximized === "boolean") {
      result.maximized = obj.maximized;
    }
    return result;
  } catch {
    return null;
  }
}

function writeStoredState(storageKey: string, state: StoredPanelState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Storage may be blocked or full; fail silently.
  }
}

export function clampPanelSize(
  size: PanelSize,
  min: PanelSize,
  maxMargin: number,
  bottomOffset: number
): PanelSize {
  if (typeof window === "undefined") return size;
  const maxW = Math.max(100, window.innerWidth - maxMargin * 2);
  const maxH = Math.max(100, window.innerHeight - maxMargin - Math.max(maxMargin, bottomOffset));
  const minW = Math.min(min.width, maxW);
  const minH = Math.min(min.height, maxH);
  return {
    width: Math.round(Math.min(maxW, Math.max(minW, size.width))),
    height: Math.round(Math.min(maxH, Math.max(minH, size.height))),
  };
}

export function useResizablePanel({
  min,
  defaultSize,
  maxMargin = 16,
  bottomOffset = 0,
  storageKey,
  disabled = false,
}: UseResizablePanelOptions) {
  const panelRef = useRef<HTMLDivElement>(null);

  const [size, setSize] = useState<PanelSize>(() => {
    const stored = readStoredState(storageKey);
    const initial = {
      width: stored?.width ?? defaultSize.width,
      height: stored?.height ?? defaultSize.height,
    };
    return clampPanelSize(initial, min, maxMargin, bottomOffset);
  });

  const [maximized, setMaximized] = useState<boolean>(() => {
    const stored = readStoredState(storageKey);
    return stored?.maximized ?? false;
  });

  const [isDragging, setIsDragging] = useState(false);

  const liveSizeRef = useRef<PanelSize>(size);
  const maximizedRef = useRef<boolean>(maximized);

  useEffect(() => {
    liveSizeRef.current = size;
  }, [size]);

  useEffect(() => {
    maximizedRef.current = maximized;
  }, [maximized]);

  // Persist changes to localStorage
  const persist = useCallback(
    (nextSize: PanelSize, nextMaximized: boolean) => {
      writeStoredState(storageKey, {
        width: nextSize.width,
        height: nextSize.height,
        maximized: nextMaximized,
      });
    },
    [storageKey]
  );

  // Sync CSS variables / inline dimensions on the panel element
  const applyDomSize = useCallback((nextSize: PanelSize) => {
    const el = panelRef.current;
    if (!el) return;
    el.style.width = `${nextSize.width}px`;
    el.style.height = `${nextSize.height}px`;
  }, []);

  // Re-clamp on window resize (debounced 100ms)
  useEffect(() => {
    if (typeof window === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const handleResize = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        setSize((prev) => {
          const clamped = clampPanelSize(prev, min, maxMargin, bottomOffset);
          liveSizeRef.current = clamped;
          if (!maximizedRef.current && !disabled) {
            applyDomSize(clamped);
          }
          if (clamped.width !== prev.width || clamped.height !== prev.height) {
            persist(clamped, maximizedRef.current);
          }
          return clamped;
        });
      }, 100);
    };

    window.addEventListener("resize", handleResize);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("resize", handleResize);
    };
  }, [min, maxMargin, bottomOffset, disabled, applyDomSize, persist]);

  const setMaximizedAndPersist = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setMaximized((prev) => {
        const resolved = typeof next === "function" ? next(prev) : next;
        maximizedRef.current = resolved;
        persist(liveSizeRef.current, resolved);
        return resolved;
      });
    },
    [persist]
  );

  const resetSize = useCallback(() => {
    const clamped = clampPanelSize(defaultSize, min, maxMargin, bottomOffset);
    liveSizeRef.current = clamped;
    setSize(clamped);
    setMaximized(false);
    maximizedRef.current = false;
    applyDomSize(clamped);
    persist(clamped, false);
  }, [defaultSize, min, maxMargin, bottomOffset, applyDomSize, persist]);

  const dragStateRef = useRef<{
    dir: ResizeDirection;
    startX: number;
    startY: number;
    startSize: PanelSize;
    pointerId: number;
    target: HTMLElement;
  } | null>(null);

  const cleanupDrag = useCallback(() => {
    document.documentElement.style.userSelect = "";
    document.body.style.userSelect = "";
    setIsDragging(false);
  }, []);

  const startResize = useCallback(
    (dir: ResizeDirection, e: React.PointerEvent<HTMLElement>) => {
      if (disabled || maximizedRef.current) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;

      e.preventDefault();
      e.stopPropagation();

      const target = e.currentTarget;
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable in synthetic tests
      }

      const currentRect = panelRef.current?.getBoundingClientRect();
      const startSize: PanelSize = currentRect
        ? { width: Math.round(currentRect.width), height: Math.round(currentRect.height) }
        : liveSizeRef.current;

      dragStateRef.current = {
        dir,
        startX: e.clientX,
        startY: e.clientY,
        startSize,
        pointerId: e.pointerId,
        target,
      };

      document.documentElement.style.userSelect = "none";
      document.body.style.userSelect = "none";
      setIsDragging(true);
    },
    [disabled]
  );

  const onResizeMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const drag = dragStateRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;

      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;

      let nextWidth = drag.startSize.width;
      let nextHeight = drag.startSize.height;

      if (drag.dir.includes("w")) nextWidth = drag.startSize.width - dx;
      if (drag.dir.includes("e")) nextWidth = drag.startSize.width + dx;
      if (drag.dir.includes("n")) nextHeight = drag.startSize.height - dy;
      if (drag.dir.includes("s")) nextHeight = drag.startSize.height + dy;

      const clamped = clampPanelSize(
        { width: nextWidth, height: nextHeight },
        min,
        maxMargin,
        bottomOffset
      );

      liveSizeRef.current = clamped;
      applyDomSize(clamped);
    },
    [min, maxMargin, bottomOffset, applyDomSize]
  );

  const endResize = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const drag = dragStateRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;

      try {
        if (drag.target.hasPointerCapture(e.pointerId)) {
          drag.target.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }

      dragStateRef.current = null;
      cleanupDrag();

      const finalSize = liveSizeRef.current;
      setSize(finalSize);
      persist(finalSize, maximizedRef.current);
    },
    [cleanupDrag, persist]
  );

  useEffect(() => {
    return () => {
      if (dragStateRef.current) {
        cleanupDrag();
      }
    };
  }, [cleanupDrag]);

  return {
    panelRef,
    size,
    maximized,
    setMaximized: setMaximizedAndPersist,
    isDragging,
    resetSize,
    handleProps: {
      onPointerDown: startResize,
      onPointerMove: onResizeMove,
      onPointerUp: endResize,
      onPointerCancel: endResize,
    },
  };
}
