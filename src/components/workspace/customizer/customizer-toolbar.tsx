"use client";

import { useState } from "react";
import {
  LayoutGrid,
  Lock,
  Unlock,
  Undo2,
  Redo2,
  Plus,
  Palette,
  RotateCcw,
  Download,
  Upload,
  Save,
  Maximize,
  Sliders,
} from "lucide-react";
import type {
  LayoutMode,
  WidgetKind,
  WidgetShape,
  WorkspaceLayoutDoc,
} from "@/lib/workspace/customizer/types";
import {
  ACCENT_PRESETS,
  getAvailableWidgetCatalog,
  THEME_PRESETS,
} from "@/lib/workspace/customizer/presets";
import { checkColorContrast } from "@/lib/workspace/customizer/contrast";

export function CustomizerToolbar({
  isAuthenticated,
  layout,
  savedLayouts,
  canUndo,
  canRedo,
  saveStatus,
  onSetMode,
  onToggleLock,
  onUndo,
  onRedo,
  onBringAllBack,
  onAddWidget,
  onSaveLayout,
  onSelectLayout,
  onResetDefault,
  onExportJson,
  onImportJson,
  onUpdateStyle,
  onUploadBackground,
  onClearBackground,
  onUploadCoreAvatar,
  onClearCoreAvatar,
}: {
  isAuthenticated: boolean;
  layout: WorkspaceLayoutDoc;
  savedLayouts: WorkspaceLayoutDoc[];
  canUndo: boolean;
  canRedo: boolean;
  saveStatus: string;
  onSetMode: (mode: LayoutMode) => void;
  onToggleLock: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onBringAllBack: () => void;
  onAddWidget: (kind: WidgetKind) => void;
  onSaveLayout: (name: string) => void;
  onSelectLayout: (id: string) => void;
  onResetDefault: () => void;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => void;
  onUpdateStyle: (patch: Partial<WorkspaceLayoutDoc["style"]>) => void;
  onUploadBackground: (file: File) => Promise<void>;
  onClearBackground: () => void;
  onUploadCoreAvatar: (file: File) => Promise<void>;
  onClearCoreAvatar: () => void;
}) {
  const [openDrawer, setOpenDrawer] = useState<"none" | "widgets" | "style" | "layouts">("none");
  const [layoutNameDraft, setLayoutNameDraft] = useState(layout.name);
  const [bgError, setBgError] = useState<string | null>(null);

  const contrast = checkColorContrast(layout.style.textColor, layout.style.panelBgColor);
  const catalog = getAvailableWidgetCatalog();

  return (
    <div className="relative z-30">
      <div className="ws-panel flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="ws-mono text-[10px] text-[var(--ws-muted)] mr-1">MODE:</span>
          {(["grid", "free", "focus"] as LayoutMode[]).map((m) => (
            <button
              key={m}
              type="button"
              data-testid={`ws-mode-${m}`}
              onClick={() => onSetMode(m)}
              className={`ws-btn text-[11px] px-2.5 py-1 ${
                layout.mode === m ? "" : "ws-btn--ghost"
              }`}
            >
              {m}
            </button>
          ))}

          <button
            type="button"
            data-testid="ws-lock-toggle"
            onClick={onToggleLock}
            aria-label={layout.locked ? "Unlock layout" : "Lock layout"}
            className="ws-btn ws-btn--ghost text-[11px] px-2.5 py-1"
          >
            {layout.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            {layout.locked ? "Locked" : "Unlocked"}
          </button>

          <button
            type="button"
            data-testid="ws-undo"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="Undo layout change"
            className="ws-btn ws-btn--ghost text-[11px] px-2 py-1"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="ws-redo"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="Redo layout change"
            className="ws-btn ws-btn--ghost text-[11px] px-2 py-1"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="ws-bring-back"
            onClick={onBringAllBack}
            className="ws-btn ws-btn--ghost text-[11px] px-2.5 py-1"
          >
            <Maximize className="h-3.5 w-3.5" />
            Bring all windows back
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="ws-mono text-[10px] text-[var(--ws-muted)] mr-1">{saveStatus}</span>
          <button
            type="button"
            data-testid="ws-open-widgets"
            onClick={() => setOpenDrawer((d) => (d === "widgets" ? "none" : "widgets"))}
            className="ws-btn ws-btn--ghost text-[11px] px-2.5 py-1"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Widget
          </button>
          <button
            type="button"
            data-testid="ws-open-style"
            onClick={() => setOpenDrawer((d) => (d === "style" ? "none" : "style"))}
            className="ws-btn ws-btn--ghost text-[11px] px-2.5 py-1"
          >
            <Palette className="h-3.5 w-3.5" />
            Look &amp; Feel
          </button>
          <button
            type="button"
            data-testid="ws-open-layouts"
            onClick={() => setOpenDrawer((d) => (d === "layouts" ? "none" : "layouts"))}
            className="ws-btn ws-btn--ghost text-[11px] px-2.5 py-1"
          >
            <Sliders className="h-3.5 w-3.5" />
            Layouts
          </button>
        </div>
      </div>

      {/* Add Widget Panel */}
      {openDrawer === "widgets" && (
        <div
          data-testid="ws-widget-library"
          className="ws-panel mt-2 p-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-4 text-xs"
        >
          {catalog.map((item) => (
            <button
              key={item.kind}
              type="button"
              data-testid={`ws-add-widget-${item.kind}`}
              onClick={() => onAddWidget(item.kind)}
              className="ws-btn ws-btn--ghost flex-col items-start text-left p-2.5 h-auto"
            >
              <span className="font-semibold text-[var(--ws-gold)]">+ {item.title}</span>
              <span className="text-[11px] text-[var(--ws-muted)] font-normal normal-case">
                {item.description}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Look & Feel + Background Panel */}
      {openDrawer === "style" && (
        <div data-testid="ws-style-panel" className="ws-panel mt-2 p-4 grid gap-4 md:grid-cols-3 text-xs">
          <div className="space-y-2.5">
            <h4 className="ws-display font-bold text-[var(--ws-gold)]">Theme Preset &amp; Colors</h4>
            <select
              value={layout.style.presetId}
              data-testid="ws-theme-preset"
              onChange={(e) => {
                const preset = THEME_PRESETS.find((p) => p.id === e.target.value);
                if (!preset) return;
                onUpdateStyle({
                  presetId: preset.id,
                  accentColor: preset.accentColor,
                  textColor: preset.textColor,
                  panelBgColor: preset.panelBgColor,
                  defaultWidgetStyle: {
                    ...layout.style.defaultWidgetStyle,
                    borderColor: preset.borderColor,
                  },
                });
              }}
              className="ws-input text-xs"
            >
              {THEME_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap gap-1.5">
              {ACCENT_PRESETS.map((a) => (
                <button
                  key={a.hex}
                  type="button"
                  onClick={() => onUpdateStyle({ accentColor: a.hex })}
                  className="ws-chip cursor-pointer"
                  style={{ borderColor: a.hex, color: a.hex }}
                >
                  {a.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label>
                <span className="text-[10px] text-[var(--ws-muted)] block">Text Color</span>
                <input
                  type="color"
                  value={layout.style.textColor}
                  data-testid="ws-color-text"
                  onChange={(e) => onUpdateStyle({ textColor: e.target.value })}
                  className="h-8 w-full bg-transparent"
                />
              </label>
              <label>
                <span className="text-[10px] text-[var(--ws-muted)] block">Panel Bg</span>
                <input
                  type="color"
                  value={layout.style.panelBgColor}
                  data-testid="ws-color-bg"
                  onChange={(e) => onUpdateStyle({ panelBgColor: e.target.value })}
                  className="h-8 w-full bg-transparent"
                />
              </label>
            </div>
            {contrast.warning && (
              <p
                data-testid="ws-contrast-warning"
                className={`text-[11px] ${
                  contrast.allowed ? "text-[var(--ws-warn)]" : "text-[var(--ws-danger)]"
                }`}
              >
                {contrast.warning}
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            <h4 className="ws-display font-bold text-[var(--ws-gold)]">Shape &amp; Typography</h4>
            <select
              value={layout.style.defaultWidgetStyle.shape}
              data-testid="ws-shape-select"
              onChange={(e) =>
                onUpdateStyle({
                  defaultWidgetStyle: {
                    ...layout.style.defaultWidgetStyle,
                    shape: e.target.value as WidgetShape,
                  },
                })
              }
              className="ws-input text-xs"
            >
              <option value="chamfered">Chamfered (Default)</option>
              <option value="rectangle">Rectangle</option>
              <option value="rounded">Rounded</option>
              <option value="pill">Pill</option>
              <option value="hexagon">Hexagon</option>
              <option value="none">Frameless</option>
            </select>

            <label className="block">
              <span className="text-[10px] text-[var(--ws-muted)]">
                Opacity ({Math.round(layout.style.defaultWidgetStyle.opacity * 100)}%)
              </span>
              <input
                type="range"
                min={0.25}
                max={1}
                step={0.05}
                value={layout.style.defaultWidgetStyle.opacity}
                onChange={(e) =>
                  onUpdateStyle({
                    defaultWidgetStyle: {
                      ...layout.style.defaultWidgetStyle,
                      opacity: Number(e.target.value),
                    },
                  })
                }
                className="w-full"
              />
            </label>

            <select
              value={layout.style.fontFamily}
              onChange={(e) =>
                onUpdateStyle({ fontFamily: e.target.value as WorkspaceLayoutDoc["style"]["fontFamily"] })
              }
              className="ws-input text-xs"
            >
              <option value="rajdhani">Font: Rajdhani</option>
              <option value="inter">Font: Inter</option>
              <option value="mono">Font: JetBrains Mono</option>
            </select>
          </div>

          <div className="space-y-2.5">
            <h4 className="ws-display font-bold text-[var(--ws-gold)]">Background &amp; IU Core</h4>
            {isAuthenticated ? (
              <>
                <label className="block border border-dashed border-[var(--ws-line)] p-2 text-center cursor-pointer">
                  <span>Upload custom background (JPG/PNG/WebP)</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    data-testid="ws-bg-upload"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setBgError(null);
                      try {
                        await onUploadBackground(f);
                      } catch (err) {
                        setBgError(err instanceof Error ? err.message : "Upload failed");
                      }
                    }}
                  />
                </label>
                {layout.style.background.imageUrl && (
                  <button
                    type="button"
                    data-testid="ws-bg-clear"
                    onClick={onClearBackground}
                    className="ws-btn ws-btn--ghost text-[11px] w-full"
                  >
                    Remove image / restore default
                  </button>
                )}
                <label className="block border border-dashed border-[var(--ws-line)] p-2 text-center cursor-pointer">
                  <span>Upload IU Core avatar</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) await onUploadCoreAvatar(f);
                    }}
                  />
                </label>
                {layout.style.coreAvatarUrl && (
                  <button
                    type="button"
                    onClick={onClearCoreAvatar}
                    className="ws-btn ws-btn--ghost text-[11px] w-full"
                  >
                    Restore IU Core mark
                  </button>
                )}
                {bgError && <p className="text-[11px] text-[var(--ws-danger)]">{bgError}</p>}
              </>
            ) : (
              <p className="text-[var(--ws-muted)]">Sign in to upload private custom backgrounds.</p>
            )}
          </div>
        </div>
      )}

      {/* Save / Load / Export / Import Layouts Panel */}
      {openDrawer === "layouts" && (
        <div data-testid="ws-layouts-panel" className="ws-panel mt-2 p-4 space-y-3 text-xs">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={layoutNameDraft}
              onChange={(e) => setLayoutNameDraft(e.target.value)}
              placeholder="Layout name"
              data-testid="ws-layout-name"
              className="ws-input text-xs w-56"
            />
            <button
              type="button"
              data-testid="ws-layout-save"
              onClick={() => onSaveLayout(layoutNameDraft || "Custom Layout")}
              className="ws-btn text-xs"
            >
              <Save className="h-3.5 w-3.5" />
              Save Layout
            </button>
            <button
              type="button"
              data-testid="ws-layout-reset"
              onClick={onResetDefault}
              className="ws-btn ws-btn--ghost text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Default
            </button>
            <button
              type="button"
              data-testid="ws-layout-export"
              onClick={onExportJson}
              className="ws-btn ws-btn--ghost text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <label className="ws-btn ws-btn--ghost text-xs cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Import JSON
              <input
                type="file"
                accept="application/json"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportJson(await f.text());
                }}
              />
            </label>
          </div>

          {savedLayouts.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
              {savedLayouts.map((sl) => (
                <button
                  key={sl.id}
                  type="button"
                  onClick={() => onSelectLayout(sl.id)}
                  className={`ws-btn text-xs ${sl.id === layout.id ? "" : "ws-btn--ghost"}`}
                >
                  <LayoutGrid className="h-3 w-3" />
                  {sl.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
