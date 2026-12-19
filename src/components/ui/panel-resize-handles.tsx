"use client";

import type { ResizeDirection } from "@/hooks/use-resizable-panel";

export interface PanelResizeHandleProps {
  onPointerDown: (dir: ResizeDirection, e: React.PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerCancel: (e: React.PointerEvent<HTMLElement>) => void;
}

interface PanelResizeHandlesProps {
  handleProps: PanelResizeHandleProps;
  onResetSize?: () => void;
  disabled?: boolean;
}

const EDGE_HANDLES: Array<{
  dir: ResizeDirection;
  className: string;
  label: string;
}> = [
  { dir: "n", className: "iyu-resize-handle iyu-resize-handle--n", label: "Resize top" },
  { dir: "s", className: "iyu-resize-handle iyu-resize-handle--s", label: "Resize bottom" },
  { dir: "w", className: "iyu-resize-handle iyu-resize-handle--w", label: "Resize left" },
  { dir: "e", className: "iyu-resize-handle iyu-resize-handle--e", label: "Resize right" },
];

const CORNER_HANDLES: Array<{
  dir: ResizeDirection;
  className: string;
  label: string;
}> = [
  { dir: "nw", className: "iyu-resize-handle iyu-resize-handle--nw", label: "Resize top-left corner" },
  { dir: "ne", className: "iyu-resize-handle iyu-resize-handle--ne", label: "Resize top-right corner" },
  { dir: "sw", className: "iyu-resize-handle iyu-resize-handle--sw", label: "Resize bottom-left corner" },
  { dir: "se", className: "iyu-resize-handle iyu-resize-handle--se", label: "Resize bottom-right corner" },
];

export function PanelResizeHandles({
  handleProps,
  onResetSize,
  disabled = false,
}: PanelResizeHandlesProps) {
  if (disabled) return null;

  return (
    <>
      {EDGE_HANDLES.map(({ dir, className, label }) => (
        <div
          key={dir}
          role="separator"
          aria-label={label}
          data-testid={`panel-resize-${dir}`}
          className={className}
          onPointerDown={(e) => handleProps.onPointerDown(dir, e)}
          onPointerMove={handleProps.onPointerMove}
          onPointerUp={handleProps.onPointerUp}
          onPointerCancel={handleProps.onPointerCancel}
        />
      ))}

      {CORNER_HANDLES.map(({ dir, className, label }) => {
        const isNw = dir === "nw";
        return (
          <div
            key={dir}
            role="separator"
            aria-label={label}
            title={isNw ? "Drag to resize · Double-click to reset size" : label}
            data-testid={`panel-resize-${dir}`}
            className={className}
            onPointerDown={(e) => handleProps.onPointerDown(dir, e)}
            onPointerMove={handleProps.onPointerMove}
            onPointerUp={handleProps.onPointerUp}
            onPointerCancel={handleProps.onPointerCancel}
            onDoubleClick={isNw ? onResetSize : undefined}
          >
            {isNw && (
              <svg
                className="iyu-resize-grip"
                width="10"
                height="10"
                viewBox="0 0 10 10"
                aria-hidden="true"
              >
                <path
                  d="M2 8L8 2M2 4.5L4.5 2"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </div>
        );
      })}
    </>
  );
}
