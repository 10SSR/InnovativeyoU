"use client";

import { useRef, useState, type CSSProperties } from "react";
import { Maximize2, Minimize2, Minus, EyeOff, Focus } from "lucide-react";
import type { ResizeDirection } from "@/hooks/use-resizable-panel";
import type { WidgetStyle, WorkspaceGlobalStyle, WorkspaceWidgetInstance } from "@/lib/workspace/customizer/types";
import { snapToGrid } from "@/lib/workspace/customizer/geometry";

const HANDLES: { dir: ResizeDirection; className: string }[] = [
  { dir: "n", className: "top-0 left-2 right-2 h-1.5 cursor-n-resize" },
  { dir: "s", className: "bottom-0 left-2 right-2 h-1.5 cursor-s-resize" },
  { dir: "e", className: "right-0 top-2 bottom-2 w-1.5 cursor-e-resize" },
  { dir: "w", className: "left-0 top-2 bottom-2 w-1.5 cursor-w-resize" },
  { dir: "nw", className: "top-0 left-0 h-3 w-3 cursor-nw-resize" },
  { dir: "ne", className: "top-0 right-0 h-3 w-3 cursor-ne-resize" },
  { dir: "sw", className: "bottom-0 left-0 h-3 w-3 cursor-sw-resize" },
  { dir: "se", className: "bottom-0 right-0 h-3 w-3 cursor-se-resize" },
];

function getShapeStyle(style: WidgetStyle): CSSProperties {
  const r = style.cornerRadius ?? 12;
  switch (style.shape) {
    case "rectangle":
      return { borderRadius: 0 };
    case "rounded":
      return { borderRadius: `${r}px` };
    case "pill":
      return { borderRadius: "9999px" };
    case "circle":
      return { borderRadius: "50%" };
    case "hexagon":
      return {
        clipPath: "polygon(12% 0%, 88% 0%, 100% 50%, 88% 100%, 12% 100%, 0% 50%)",
      };
    case "none":
      return { border: "none", background: "transparent", boxShadow: "none", backdropFilter: "none" };
    case "chamfered":
    default:
      return {
        clipPath: `polygon(${r}px 0, calc(100% - ${r}px) 0, 100% ${r}px, 100% calc(100% - ${r}px), calc(100% - ${r}px) 100%, ${r}px 100%, 0 calc(100% - ${r}px), 0 ${r}px)`,
      };
  }
}

export function WorkspaceWindow({
  widget,
  globalStyle,
  locked,
  gridSnap,
  gridSize,
  isFocusedMode,
  onFocus,
  onChange,
  onDragStateChange,
  onAnnounce,
  onToggleFocusWidget,
  children,
}: {
  widget: WorkspaceWidgetInstance;
  globalStyle: WorkspaceGlobalStyle;
  locked: boolean;
  gridSnap: boolean;
  gridSize: number;
  isFocusedMode: boolean;
  onFocus: (id: string) => void;
  onChange: (id: string, patch: Partial<WorkspaceWidgetInstance>) => void;
  onDragStateChange: (dragging: boolean) => void;
  onAnnounce: (msg: string) => void;
  onToggleFocusWidget: (id: string) => void;
  children: React.ReactNode;
}) {
  const mergedStyle: WidgetStyle = {
    ...globalStyle.defaultWidgetStyle,
    ...(widget.style ?? {}),
  };

  const [kbMoveMode, setKbMoveMode] = useState(false);
  const dragRef = useRef<{
    type: "move" | "resize";
    dir?: ResizeDirection;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const windowRef = useRef<HTMLDivElement>(null);

  const startPointerMove = (e: React.PointerEvent) => {
    if (locked || widget.maximized || isFocusedMode) return;
    if ((e.target as HTMLElement).closest("button, input, select, textarea, a")) return;
    e.preventDefault();
    onFocus(widget.id);
    onDragStateChange(true);

    dragRef.current = {
      type: "move",
      startX: e.clientX,
      startY: e.clientY,
      origX: widget.x,
      origY: widget.y,
      origW: widget.w,
      origH: widget.h,
    };

    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d || !windowRef.current) return;
      const nx = snapToGrid(d.origX + (ev.clientX - d.startX), gridSize, gridSnap);
      const ny = snapToGrid(d.origY + (ev.clientY - d.startY), gridSize, gridSnap);
      windowRef.current.style.transform = `translate3d(${Math.max(0, nx)}px, ${Math.max(0, ny)}px, 0)`;
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      onDragStateChange(false);
      const d = dragRef.current;
      dragRef.current = null;
      if (!d) return;
      const nx = Math.max(0, snapToGrid(d.origX + (ev.clientX - d.startX), gridSize, gridSnap));
      const ny = Math.max(0, snapToGrid(d.origY + (ev.clientY - d.startY), gridSize, gridSnap));
      onChange(widget.id, { x: nx, y: ny });
      onAnnounce(`Moved ${widget.title} to ${nx}, ${ny}`);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startPointerResize = (dir: ResizeDirection, e: React.PointerEvent) => {
    if (locked || widget.maximized || isFocusedMode) return;
    e.preventDefault();
    e.stopPropagation();
    onFocus(widget.id);
    onDragStateChange(true);

    dragRef.current = {
      type: "resize",
      dir,
      startX: e.clientX,
      startY: e.clientY,
      origX: widget.x,
      origY: widget.y,
      origW: widget.w,
      origH: widget.h,
    };

    const computeRect = (ev: PointerEvent) => {
      const d = dragRef.current!;
      const dx = ev.clientX - d.startX;
      const dy = ev.clientY - d.startY;
      let x = d.origX;
      let y = d.origY;
      let w = d.origW;
      let h = d.origH;

      if (dir.includes("e")) w = Math.max(220, d.origW + dx);
      if (dir.includes("s")) h = Math.max(120, d.origH + dy);
      if (dir.includes("w")) {
        const nextW = Math.max(220, d.origW - dx);
        x = d.origX + (d.origW - nextW);
        w = nextW;
      }
      if (dir.includes("n")) {
        const nextH = Math.max(120, d.origH - dy);
        y = d.origY + (d.origH - nextH);
        h = nextH;
      }

      return {
        x: Math.max(0, snapToGrid(x, gridSize, gridSnap)),
        y: Math.max(0, snapToGrid(y, gridSize, gridSnap)),
        w: snapToGrid(w, gridSize, gridSnap),
        h: snapToGrid(h, gridSize, gridSnap),
      };
    };

    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current || !windowRef.current) return;
      const r = computeRect(ev);
      windowRef.current.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`;
      windowRef.current.style.width = `${r.w}px`;
      windowRef.current.style.height = `${r.h}px`;
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      onDragStateChange(false);
      if (!dragRef.current) return;
      const r = computeRect(ev);
      dragRef.current = null;
      onChange(widget.id, r);
      onAnnounce(`Resized ${widget.title} to ${r.w} by ${r.h}`);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (locked || widget.maximized || isFocusedMode) return;
    if (e.key === "Enter" && e.target === windowRef.current) {
      e.preventDefault();
      const next = !kbMoveMode;
      setKbMoveMode(next);
      onAnnounce(
        next
          ? `${widget.title} move mode on. Use arrow keys to move, Shift+Arrow to resize, Enter to exit.`
          : `${widget.title} move mode off.`
      );
      return;
    }
    if (e.key === "Escape" && kbMoveMode) {
      setKbMoveMode(false);
      onAnnounce(`${widget.title} move mode off.`);
      return;
    }
    if (!kbMoveMode) return;
    const step = gridSnap ? gridSize : 12;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      if (e.shiftKey) {
        const dw = e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0;
        const dh = e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0;
        onChange(widget.id, {
          w: Math.max(220, widget.w + dw),
          h: Math.max(120, widget.h + dh),
        });
      } else {
        const dx = e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0;
        const dy = e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0;
        onChange(widget.id, {
          x: Math.max(0, widget.x + dx),
          y: Math.max(0, widget.y + dy),
        });
      }
    }
  };

  if (widget.hidden) return null;

  const isFrameless = mergedStyle.shape === "none";
  const accent = mergedStyle.accentColor || globalStyle.accentColor;
  const shapeCss = getShapeStyle(mergedStyle);

  const boxStyle: CSSProperties =
    widget.maximized || isFocusedMode
      ? {
          position: "fixed",
          inset: "68px 16px 72px 16px",
          zIndex: 45,
          width: "auto",
          height: "auto",
          transform: "none",
        }
      : {
          position: "absolute",
          left: 0,
          top: 0,
          width: `${widget.w}px`,
          height: widget.minimized ? "42px" : `${widget.h}px`,
          transform: `translate3d(${widget.x}px, ${widget.y}px, 0)`,
          zIndex: widget.z,
          willChange: "transform",
        };

  return (
    <div
      ref={windowRef}
      tabIndex={0}
      role="region"
      aria-label={widget.title}
      data-testid={`ws-widget-${widget.id}`}
      onPointerDown={() => onFocus(widget.id)}
      onKeyDown={handleKeyDown}
      style={{
        ...boxStyle,
        ...shapeCss,
        backgroundColor: isFrameless ? "transparent" : globalStyle.panelBgColor,
        opacity: isFrameless ? 1 : mergedStyle.opacity,
        backdropFilter: isFrameless || mergedStyle.blur <= 0 ? "none" : `blur(${mergedStyle.blur}px)`,
        border: isFrameless ? "none" : `${mergedStyle.borderWidth}px solid ${mergedStyle.borderColor}`,
        boxShadow:
          isFrameless || !mergedStyle.shadow
            ? "none"
            : `0 0 ${Math.round(mergedStyle.glowIntensity * 24)}px ${accent}33, 0 10px 28px rgba(0,0,0,0.45)`,
        color: globalStyle.textColor,
      }}
      className={`flex flex-col overflow-hidden transition-shadow ${
        kbMoveMode ? "ring-2 ring-[var(--ws-gold)]" : ""
      }`}
    >
      {mergedStyle.showHeader && (
        <div
          data-testid={`ws-widget-header-${widget.id}`}
          onPointerDown={startPointerMove}
          className={`flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 select-none ${
            locked ? "cursor-default" : "cursor-grab active:cursor-grabbing"
          }`}
        >
          <span
            className="ws-display text-xs font-bold truncate"
            style={{ color: accent }}
          >
            {widget.title}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid={`ws-widget-focus-${widget.id}`}
              aria-label={`Focus ${widget.title}`}
              onClick={() => onToggleFocusWidget(widget.id)}
              className="p-1 opacity-75 hover:opacity-100"
            >
              <Focus className="h-3 w-3" />
            </button>
            <button
              type="button"
              data-testid={`ws-widget-min-${widget.id}`}
              aria-label={`Minimize ${widget.title}`}
              onClick={() => onChange(widget.id, { minimized: !widget.minimized, maximized: false })}
              className="p-1 opacity-75 hover:opacity-100"
            >
              <Minus className="h-3 w-3" />
            </button>
            <button
              type="button"
              data-testid={`ws-widget-max-${widget.id}`}
              aria-label={`Maximize ${widget.title}`}
              onClick={() => onChange(widget.id, { maximized: !widget.maximized, minimized: false })}
              className="p-1 opacity-75 hover:opacity-100"
            >
              {widget.maximized ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            </button>
            <button
              type="button"
              data-testid={`ws-widget-hide-${widget.id}`}
              aria-label={`Hide ${widget.title}`}
              onClick={() => onChange(widget.id, { hidden: true })}
              className="p-1 opacity-75 hover:opacity-100"
            >
              <EyeOff className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {!widget.minimized && (
        <div className="flex-1 overflow-auto p-3">{children}</div>
      )}

      {!locked && !widget.maximized && !widget.minimized && !isFocusedMode &&
        HANDLES.map((h) => (
          <div
            key={h.dir}
            data-testid={`ws-resize-${widget.id}-${h.dir}`}
            onPointerDown={(e) => startPointerResize(h.dir, e)}
            className={`absolute z-20 ${h.className}`}
          />
        ))}
    </div>
  );
}
