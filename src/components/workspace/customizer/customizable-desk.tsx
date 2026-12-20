"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import type {
  LayoutMode,
  WidgetKind,
  WorkspaceLayoutDoc,
  WorkspaceWidgetInstance,
} from "@/lib/workspace/customizer/types";
import {
  createDefaultLayout,
  getAvailableWidgetCatalog,
} from "@/lib/workspace/customizer/presets";
import {
  bringAllWindowsBack,
  clampLayoutToViewport,
} from "@/lib/workspace/customizer/geometry";
import { WorkspaceWindow } from "./workspace-window";
import { CustomizerToolbar } from "./customizer-toolbar";
import {
  BatteryRuntimeCalcWidget,
  BenchTimerWidget,
  ImageBoardWidget,
  LedResistorCalcWidget,
  OhmsLawCalcWidget,
  ScratchChecklistWidget,
  ScratchNotesWidget,
  VoltageDividerCalcWidget,
} from "./calculators";

export function CustomizableDesk({
  isAuthenticated,
  initialLayouts,
  renderCoreWidget,
}: {
  isAuthenticated: boolean;
  initialLayouts?: WorkspaceLayoutDoc[];
  renderCoreWidget: (kind: WidgetKind) => React.ReactNode;
}) {
  const [savedLayouts, setSavedLayouts] = useState<WorkspaceLayoutDoc[]>(initialLayouts ?? []);
  const [layout, setLayout] = useState<WorkspaceLayoutDoc>(() =>
    initialLayouts?.[0] ?? createDefaultLayout(null)
  );
  const [past, setPast] = useState<WorkspaceLayoutDoc[]>([]);
  const [future, setFuture] = useState<WorkspaceLayoutDoc[]>([]);
  const [saveStatus, setSaveStatus] = useState("Ready");
  const [announcement, setAnnouncement] = useState("");
  const [isDraggingAny, setIsDraggingAny] = useState(false);
  const [boardImages, setBoardImages] = useState<Record<string, string>>({});

  const saveTimerRef = useRef<number | null>(null);

  // Load layouts from Firestore on mount for authenticated users
  useEffect(() => {
    if (!isAuthenticated) return;
    fetch("/api/workspace/layouts")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.layouts?.length) {
          setSavedLayouts(data.layouts);
          const first = data.layouts[0] as WorkspaceLayoutDoc;
          setLayout((prev) => ({
            ...first,
            widgets: clampLayoutToViewport(first.widgets ?? prev.widgets, {
              width: window.innerWidth,
              height: Math.max(640, window.innerHeight - 140),
            }),
          }));
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  // Clamp windows whenever viewport resizes
  useEffect(() => {
    const onResize = () => {
      setLayout((prev) => ({
        ...prev,
        widgets: clampLayoutToViewport(prev.widgets, {
          width: window.innerWidth,
          height: Math.max(640, window.innerHeight - 140),
        }),
      }));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const persistLayout = useCallback(
    (next: WorkspaceLayoutDoc) => {
      if (!isAuthenticated) return;
      setSaveStatus("Saving...");
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          const res = await fetch("/api/workspace/layouts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(next),
          });
          setSaveStatus(res.ok ? "Saved" : "Save error");
        } catch {
          setSaveStatus("Offline");
        }
      }, 450);
    },
    [isAuthenticated]
  );

  const commitLayout = useCallback(
    (updater: (prev: WorkspaceLayoutDoc) => WorkspaceLayoutDoc) => {
      setLayout((prev) => {
        const next = updater(prev);
        setPast((p) => [...p.slice(-19), prev]);
        setFuture([]);
        persistLayout(next);
        return next;
      });
    },
    [persistLayout]
  );

  const handleUndo = () => {
    if (past.length === 0) return;
    const prev = past[past.length - 1]!;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [layout, ...f]);
    setLayout(prev);
    persistLayout(prev);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0]!;
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, layout]);
    setLayout(next);
    persistLayout(next);
  };

  const handleFocusWidget = (id: string) => {
    setLayout((prev) => {
      const maxZ = prev.widgets.reduce((m, w) => Math.max(m, w.z), 0);
      const target = prev.widgets.find((w) => w.id === id);
      if (!target || target.z === maxZ) return prev;
      return {
        ...prev,
        widgets: prev.widgets.map((w) => (w.id === id ? { ...w, z: maxZ + 1 } : w)),
      };
    });
  };

  const handleWidgetChange = (id: string, patch: Partial<WorkspaceWidgetInstance>) => {
    commitLayout((prev) => ({
      ...prev,
      widgets: prev.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
  };

  const handleAddWidget = (kind: WidgetKind) => {
    const entry = getAvailableWidgetCatalog().find((c) => c.kind === kind);
    if (!entry) return;
    const maxZ = layout.widgets.reduce((m, w) => Math.max(m, w.z), 0);
    const newWidget: WorkspaceWidgetInstance = {
      id: `w-${kind}-${Date.now()}`,
      kind,
      title: entry.title,
      x: 40 + (layout.widgets.length % 5) * 24,
      y: 40 + (layout.widgets.length % 5) * 24,
      w: entry.defaultW,
      h: entry.defaultH,
      z: maxZ + 1,
      minimized: false,
      maximized: false,
      hidden: false,
      mobileOrder: layout.widgets.length,
      mobileSize: "M",
    };
    commitLayout((prev) => ({
      ...prev,
      widgets: [...prev.widgets, newWidget],
    }));
  };

  const uploadPrivateImage = async (file: File): Promise<{ url: string; storagePath: string }> => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/workspace/background", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Image upload rejected");
    return data;
  };

  const renderWidgetBody = (w: WorkspaceWidgetInstance) => {
    switch (w.kind) {
      case "calc_resistor_led":
        return <LedResistorCalcWidget />;
      case "calc_ohms_law":
        return <OhmsLawCalcWidget />;
      case "calc_voltage_divider":
        return <VoltageDividerCalcWidget />;
      case "calc_battery_runtime":
        return <BatteryRuntimeCalcWidget />;
      case "timer":
        return <BenchTimerWidget />;
      case "checklist":
        return <ScratchChecklistWidget />;
      case "notes_pad":
        return <ScratchNotesWidget />;
      case "image_board":
        return (
          <ImageBoardWidget
            imageUrl={boardImages[w.id] ?? null}
            onUpload={async (file) => {
              const { url } = await uploadPrivateImage(file);
              setBoardImages((prev) => ({ ...prev, [w.id]: url }));
            }}
            onClear={() =>
              setBoardImages((prev) => {
                const copy = { ...prev };
                delete copy[w.id];
                return copy;
              })
            }
          />
        );
      default:
        return renderCoreWidget(w.kind);
    }
  };

  const bg = layout.style.background;

  return (
    <div
      data-testid="ws-custom-desk"
      className={`relative flex-1 flex flex-col gap-3 ${isDraggingAny ? "select-none" : ""}`}
      style={{
        fontSize: `${layout.style.fontScale}rem`,
      }}
    >
      {/* Custom background layer */}
      {bg.mode === "image" && bg.imageUrl && (
        <div
          aria-hidden="true"
          data-testid="ws-custom-bg-layer"
          className="fixed inset-0 pointer-events-none z-0"
          style={{
            backgroundImage: `url(${bg.imageUrl})`,
            backgroundPosition: bg.position,
            backgroundSize: bg.fit,
            filter: `blur(${bg.blur}px) brightness(${bg.brightness}%)`,
            transform: `scale(${bg.zoom / 100})`,
          }}
        />
      )}

      <div className="sr-only" aria-live="polite" data-testid="ws-a11y-announce">
        {announcement}
      </div>

      <CustomizerToolbar
        isAuthenticated={isAuthenticated}
        layout={layout}
        savedLayouts={savedLayouts}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        saveStatus={saveStatus}
        onSetMode={(mode: LayoutMode) =>
          commitLayout((prev) => ({
            ...prev,
            mode,
            focusedWidgetId:
              mode === "focus" ? prev.focusedWidgetId ?? prev.widgets[0]?.id ?? null : null,
          }))
        }
        onToggleLock={() => commitLayout((prev) => ({ ...prev, locked: !prev.locked }))}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onBringAllBack={() =>
          commitLayout((prev) => ({
            ...prev,
            widgets: bringAllWindowsBack(prev.widgets, {
              width: window.innerWidth,
              height: Math.max(640, window.innerHeight - 160),
            }),
          }))
        }
        onAddWidget={handleAddWidget}
        onSaveLayout={async (name) => {
          const next: WorkspaceLayoutDoc = {
            ...layout,
            id: layout.id === "default" ? `layout-${Date.now()}` : layout.id,
            name,
            updatedAt: new Date().toISOString(),
          };
          setLayout(next);
          if (isAuthenticated) {
            const res = await fetch("/api/workspace/layouts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(next),
            });
            if (res.ok) {
              setSavedLayouts((prev) => [next, ...prev.filter((l) => l.id !== next.id)]);
              setSaveStatus("Saved");
            }
          }
        }}
        onSelectLayout={(id) => {
          const found = savedLayouts.find((l) => l.id === id);
          if (found) setLayout(found);
        }}
        onResetDefault={() => commitLayout(() => createDefaultLayout(null))}
        onExportJson={() => {
          const blob = new Blob([JSON.stringify(layout, null, 2)], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `${layout.name.toLowerCase().replace(/\s+/g, "-")}.layout.json`;
          a.click();
          URL.revokeObjectURL(url);
        }}
        onImportJson={(jsonText) => {
          try {
            const parsed = JSON.parse(jsonText) as WorkspaceLayoutDoc;
            if (Array.isArray(parsed.widgets) && parsed.style) {
              commitLayout(() => ({
                ...parsed,
                widgets: clampLayoutToViewport(parsed.widgets, {
                  width: window.innerWidth,
                  height: Math.max(640, window.innerHeight - 160),
                }),
              }));
            }
          } catch {
            // Ignore malformed JSON
          }
        }}
        onUpdateStyle={(patch) =>
          commitLayout((prev) => ({
            ...prev,
            style: { ...prev.style, ...patch },
          }))
        }
        onUploadBackground={async (file) => {
          const { url, storagePath } = await uploadPrivateImage(file);
          commitLayout((prev) => ({
            ...prev,
            style: {
              ...prev.style,
              background: {
                ...prev.style.background,
                mode: "image",
                imageUrl: url,
                imagePath: storagePath,
              },
            },
          }));
        }}
        onClearBackground={() => {
          const path = layout.style.background.imagePath;
          if (path && isAuthenticated) {
            void fetch("/api/workspace/background", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ storagePath: path }),
            });
          }
          commitLayout((prev) => ({
            ...prev,
            style: {
              ...prev.style,
              background: {
                ...prev.style.background,
                mode: "preset",
                imageUrl: null,
                imagePath: null,
              },
            },
          }));
        }}
        onUploadCoreAvatar={async (file) => {
          const { url } = await uploadPrivateImage(file);
          commitLayout((prev) => ({
            ...prev,
            style: { ...prev.style, coreAvatarUrl: url },
          }));
        }}
        onClearCoreAvatar={() =>
          commitLayout((prev) => ({
            ...prev,
            style: { ...prev.style, coreAvatarUrl: null },
          }))
        }
      />

      {/* Desktop free/grid/focus canvas */}
      <div className="hidden sm:block relative min-h-[700px] w-full flex-1">
        {layout.widgets.map((w) => {
          const isFocused = layout.mode === "focus" && layout.focusedWidgetId === w.id;
          if (layout.mode === "focus" && !isFocused) return null;
          return (
            <WorkspaceWindow
              key={w.id}
              widget={w}
              globalStyle={layout.style}
              locked={layout.locked}
              gridSnap={layout.mode === "grid"}
              gridSize={layout.gridSize}
              isFocusedMode={isFocused}
              onFocus={handleFocusWidget}
              onChange={handleWidgetChange}
              onDragStateChange={setIsDraggingAny}
              onAnnounce={setAnnouncement}
              onToggleFocusWidget={(id) =>
                commitLayout((prev) => ({
                  ...prev,
                  mode: prev.mode === "focus" && prev.focusedWidgetId === id ? "grid" : "focus",
                  focusedWidgetId:
                    prev.mode === "focus" && prev.focusedWidgetId === id ? null : id,
                }))
              }
            >
              {renderWidgetBody(w)}
            </WorkspaceWindow>
          );
        })}
      </div>

      {/* Mobile (< 640px): reorderable list + S/M/L sizing */}
      <div className="sm:hidden space-y-3" data-testid="ws-mobile-custom-list">
        {[...layout.widgets]
          .filter((w) => !w.hidden)
          .sort((a, b) => a.mobileOrder - b.mobileOrder)
          .map((w, idx, arr) => (
            <div key={w.id} className="ws-panel p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="ws-display text-xs font-bold text-[var(--ws-gold)]">
                  {w.title}
                </span>
                <div className="flex items-center gap-1">
                  {(["S", "M", "L"] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => handleWidgetChange(w.id, { mobileSize: sz })}
                      className={`ws-chip cursor-pointer ${
                        w.mobileSize === sz ? "border-[var(--ws-gold)]" : "opacity-60"
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={idx === 0}
                    aria-label="Move widget up"
                    onClick={() => {
                      const prevW = arr[idx - 1];
                      if (!prevW) return;
                      commitLayout((prev) => ({
                        ...prev,
                        widgets: prev.widgets.map((x) =>
                          x.id === w.id
                            ? { ...x, mobileOrder: prevW.mobileOrder }
                            : x.id === prevW.id
                              ? { ...x, mobileOrder: w.mobileOrder }
                              : x
                        ),
                      }));
                    }}
                    className="p-1"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === arr.length - 1}
                    aria-label="Move widget down"
                    onClick={() => {
                      const nextW = arr[idx + 1];
                      if (!nextW) return;
                      commitLayout((prev) => ({
                        ...prev,
                        widgets: prev.widgets.map((x) =>
                          x.id === w.id
                            ? { ...x, mobileOrder: nextW.mobileOrder }
                            : x.id === nextW.id
                              ? { ...x, mobileOrder: w.mobileOrder }
                              : x
                        ),
                      }));
                    }}
                    className="p-1"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div
                className={
                  w.mobileSize === "S"
                    ? "max-h-28 overflow-auto"
                    : w.mobileSize === "L"
                      ? "min-h-[240px]"
                      : "max-h-48 overflow-auto"
                }
              >
                {renderWidgetBody(w)}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
