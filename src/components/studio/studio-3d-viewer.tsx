"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import {
  Camera,
  ChevronDown,
  ChevronRight,
  Download,
  Pause,
  Play,
  RotateCcw,
  ShoppingCart,
  Tag,
  X,
} from "lucide-react";
import { CONCEPT_MODEL_LABEL } from "@/lib/studio/config";
import type { DesignSpec } from "@/lib/studio/spec-schema";
import { getSpecBounds } from "@/lib/studio/spec-schema";
import type { CatalogueMatch } from "@/lib/studio/parts/types";
import {
  buildThreeSceneFromIyu,
  disposeThreeGroup,
  parseIyuCodeToScene,
  type BuiltThreeScene,
} from "@/lib/studio/iyu-executor";
import { formatINR } from "@/lib/utils/format";

interface Studio3DViewerProps {
  spec: DesignSpec;
  code: string;
  catalogueByKey: Record<string, CatalogueMatch | null>;
  isPartial?: boolean;
  theme?: "light" | "dark";
  selectedPartId?: string | null;
  onSelectPart?: (partId: string | null) => void;
  onAddToCart?: (match: CatalogueMatch, qty: number) => void;
  onCaptureThumbnail?: (dataUrl: string) => void;
}

interface ProjectedLabel {
  partId: string;
  text: string;
  x: number;
  y: number;
  visible: boolean;
}

export function Studio3DViewer({
  spec,
  code,
  catalogueByKey,
  isPartial = false,
  theme = "dark",
  selectedPartId = null,
  onSelectPart,
  onAddToCart,
  onCaptureThumbnail,
}: Studio3DViewerProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const builtRef = useRef<BuiltThreeScene | null>(null);
  const sceneCenterRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 20, 0));

  const [showLabels, setShowLabels] = useState(true);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [playing, setPlaying] = useState(() => {
    if (typeof window === "undefined") return true;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [animSpeed, setAnimSpeed] = useState(1.0);
  const [exploded, setExploded] = useState(0);
  const [showCode, setShowCode] = useState(false);

  const playingRef = useRef(playing);
  const speedRef = useRef(animSpeed);
  const explodedRef = useRef(exploded);

  useEffect(() => {
    playingRef.current = playing;
    speedRef.current = animSpeed;
    explodedRef.current = exploded;
  }, [playing, animSpeed, exploded]);

  const bounds = useMemo(() => getSpecBounds(spec), [spec]);
  const radius = useMemo(
    () => Math.max(120, Math.hypot(bounds.size[0], bounds.size[1], bounds.size[2]) * 1.15),
    [bounds]
  );

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const width = el.clientWidth || 720;
    const height = 500;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme === "dark" ? "#0b0e14" : "#f1f5f9");

    const camera = new THREE.PerspectiveCamera(42, width / height, 1, 8000);
    const center = new THREE.Vector3(...bounds.center);
    sceneCenterRef.current.copy(center);
    camera.position.set(center.x + radius * 0.9, center.y + radius * 0.65, center.z + radius * 0.95);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    el.innerHTML = "";
    el.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.copy(center);
    controls.update();
    controlsRef.current = controls;

    // Grid & lights
    const grid = new THREE.GridHelper(
      Math.max(400, radius * 2.4),
      24,
      theme === "dark" ? 0xe8b04a : 0x3b5bff,
      theme === "dark" ? 0x262b33 : 0xcbd5e1
    );
    grid.position.y = Math.min(0, bounds.min[1]);
    scene.add(grid);

    scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    const dir = new THREE.DirectionalLight(0xffffff, 1.35);
    dir.position.set(center.x + 250, center.y + 320, center.z + 240);
    scene.add(dir);
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.45);
    rim.position.set(center.x - 200, center.y + 120, center.z - 220);
    scene.add(rim);

    // Build scene from validated iyu code (NO eval)
    const parsed = parseIyuCodeToScene(code);
    const built = buildThreeSceneFromIyu(parsed);
    builtRef.current = built;
    scene.add(built.rootGroup);

    // Auto-capture initial isometric thumbnail once
    renderer.render(scene, camera);
    if (onCaptureThumbnail) {
      try {
        const thumb = renderer.domElement.toDataURL("image/png");
        if (thumb.startsWith("data:image/png")) onCaptureThumbnail(thumb);
      } catch {
        // Ignore capture failure
      }
    }

    // Raycast click to select part
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handleClick = (ev: MouseEvent) => {
      if (!onSelectPart) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(built.rootGroup.children, true);
      const hitPartId = hits[0]?.object?.userData?.partId as string | undefined;
      if (hitPartId) onSelectPart(hitPartId);
    };
    renderer.domElement.addEventListener("click", handleClick);

    const handleResize = () => {
      if (!mountRef.current) return;
      const nw = mountRef.current.clientWidth || 720;
      camera.aspect = nw / height;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, height);
    };
    window.addEventListener("resize", handleResize);

    // Render loop paused when tab hidden
    let rafId = 0;
    let t = 0;
    let lastTime = performance.now();
    let lastLabelUpdate = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) {
        lastTime = now;
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Exploded view offsets
      const explodeFactor = explodedRef.current / 100;
      for (const [partId, obj] of built.partObjects.entries()) {
        const basePos = built.basePositions.get(partId);
        if (!basePos) continue;
        const dirVec = basePos.clone().sub(center);
        obj.position.copy(basePos).addScaledVector(dirVec, explodeFactor * 0.9);
      }

      // Animations from spec
      if (playingRef.current) {
        t += dt * speedRef.current;
        for (const anim of built.animations) {
          for (const targetId of anim.targets) {
            const obj = built.partObjects.get(targetId);
            const baseRot = built.baseRotations.get(targetId);
            if (!obj || !baseRot) continue;
            if (anim.kind === "rotate") {
              obj.rotation[anim.axis] = baseRot[anim.axis] + t * anim.speed * 1.4;
            } else if (anim.kind === "oscillate") {
              obj.rotation[anim.axis] = baseRot[anim.axis] + Math.sin(t * anim.speed * 2) * 0.45;
            } else if (anim.kind === "bob") {
              const bp = built.basePositions.get(targetId);
              if (bp) obj.position.y += Math.sin(t * anim.speed * 2) * 6;
            }
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (now - lastLabelUpdate > 80) {
        lastLabelUpdate = now;
        const rectW = renderer.domElement.clientWidth || width;
        const nextLabels: ProjectedLabel[] = [];
        for (const lbl of built.labels) {
          const obj = built.partObjects.get(lbl.partId);
          if (!obj) continue;
          const v = new THREE.Vector3();
          obj.getWorldPosition(v);
          v.y += 12;
          v.project(camera);
          const visible = v.z >= -1 && v.z <= 1;
          nextLabels.push({
            partId: lbl.partId,
            text: lbl.text,
            x: (v.x * 0.5 + 0.5) * rectW,
            y: (-v.y * 0.5 + 0.5) * height,
            visible,
          });
        }
        setLabels(nextLabels);
      }
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("click", handleClick);
      controls.dispose();
      disposeThreeGroup(built.rootGroup);
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, theme, bounds.center[0], bounds.center[1], bounds.center[2], radius]);

  const setPresetView = (view: "front" | "top" | "side" | "iso") => {
    const cam = cameraRef.current;
    const controls = controlsRef.current;
    if (!cam || !controls) return;
    const c = sceneCenterRef.current;
    if (view === "front") cam.position.set(c.x, c.y, c.z + radius * 1.45);
    else if (view === "top") cam.position.set(c.x, c.y + radius * 1.55, c.z + 1);
    else if (view === "side") cam.position.set(c.x + radius * 1.45, c.y, c.z);
    else cam.position.set(c.x + radius * 0.9, c.y + radius * 0.65, c.z + radius * 0.95);
    controls.target.copy(c);
    controls.update();
  };

  const handleExportGlb = () => {
    const built = builtRef.current;
    if (!built) return;
    const exporter = new GLTFExporter();
    exporter.parse(
      built.rootGroup,
      (result) => {
        const blob =
          result instanceof ArrayBuffer
            ? new Blob([result], { type: "model/gltf-binary" })
            : new Blob([JSON.stringify(result)], { type: "model/gltf+json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.glb`;
        a.click();
        URL.revokeObjectURL(url);
      },
      () => {},
      { binary: true }
    );
  };

  const handleExportStl = () => {
    const built = builtRef.current;
    if (!built) return;
    const exporter = new STLExporter();
    const stlText = exporter.parse(built.rootGroup);
    const blob = new Blob([stlText], { type: "model/stl" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.stl`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedPart = spec.parts.find((p) => p.id === selectedPartId) ?? null;
  const selectedMatch = selectedPart ? catalogueByKey[selectedPart.libraryKey] ?? null : null;

  return (
    <div className="space-y-3" data-testid="studio-3d-viewer">
      <div className="flex flex-col rounded-2xl border border-border bg-surface overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["front", "top", "side", "iso"] as const).map((v) => (
              <button
                key={v}
                type="button"
                data-testid={`studio-3d-view-${v}`}
                onClick={() => setPresetView(v)}
                className="rounded-full border border-border px-2.5 py-1 capitalize hover:bg-muted/10"
              >
                {v}
              </button>
            ))}
            <button
              type="button"
              data-testid="studio-3d-reset"
              onClick={() => setPresetView("iso")}
              className="rounded-full border border-border p-1.5 hover:bg-muted/10"
              aria-label="Reset 3D camera"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
            <button
              type="button"
              data-testid="studio-3d-toggle-labels"
              onClick={() => setShowLabels((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 ${
                showLabels ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted"
              }`}
            >
              <Tag className="h-3 w-3" /> Labels
            </button>
            {spec.animations.length > 0 && (
              <button
                type="button"
                data-testid="studio-3d-play-toggle"
                onClick={() => setPlaying((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-muted/10"
              >
                {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {playing ? "Pause" : "Play"}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onCaptureThumbnail && (
              <button
                type="button"
                data-testid="studio-3d-save-thumb"
                onClick={() => {
                  const dataUrl = rendererRef.current?.domElement.toDataURL("image/png");
                  if (dataUrl) onCaptureThumbnail(dataUrl);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-muted/10"
              >
                <Camera className="h-3 w-3" /> Thumbnail
              </button>
            )}
            <button
              type="button"
              data-testid="studio-3d-export-glb"
              onClick={handleExportGlb}
              className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-muted/10"
            >
              <Download className="h-3 w-3" /> GLB
            </button>
            <button
              type="button"
              data-testid="studio-3d-export-stl"
              onClick={handleExportStl}
              className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-muted/10"
            >
              <Download className="h-3 w-3" /> STL
            </button>
          </div>
        </div>

        {/* Viewport */}
        <div className="relative h-[500px] w-full overflow-hidden">
          <div ref={mountRef} className="h-full w-full" />

          {isPartial && (
            <div className="absolute top-3 left-3 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[11px] font-medium text-amber-300">
              Partial result — some checks failed
            </div>
          )}

          {showLabels &&
            labels
              .filter((l) => l.visible)
              .map((l) => (
                <button
                  key={l.partId}
                  type="button"
                  data-testid={`studio-3d-label-${l.partId}`}
                  onClick={() => onSelectPart?.(l.partId)}
                  style={{
                    transform: `translate(${l.x}px, ${l.y}px) translate(-50%, -100%)`,
                  }}
                  className={`absolute left-0 top-0 rounded-full border px-2 py-0.5 text-[10px] font-medium shadow-sm backdrop-blur transition-colors ${
                    selectedPartId === l.partId
                      ? "border-primary bg-primary text-primary-fg"
                      : "border-border bg-surface/85 text-foreground hover:border-primary"
                  }`}
                >
                  {l.text}
                </button>
              ))}

          {/* Selected Part Side Card */}
          {selectedPart && (
            <div
              data-testid="studio-3d-part-card"
              className="absolute right-3 top-3 w-64 rounded-2xl border border-border bg-surface/95 p-3.5 text-xs shadow-lg backdrop-blur"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{selectedPart.label}</div>
                  <div className="text-[11px] text-muted capitalize">{selectedPart.role}</div>
                </div>
                <button
                  type="button"
                  aria-label="Close part card"
                  onClick={() => onSelectPart?.(null)}
                  className="rounded-full p-1 hover:bg-muted/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2 font-mono text-[11px] text-muted">
                ≈ {Math.round(selectedPart.size[0])}×{Math.round(selectedPart.size[1])}×
                {Math.round(selectedPart.size[2])} mm
              </div>
              <div className="mt-3 border-t border-border pt-2.5">
                {selectedMatch ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px]">{selectedMatch.sku}</span>
                      <span className="font-semibold">{formatINR(selectedMatch.pricePaise)}</span>
                    </div>
                    <div className="text-[11px] text-muted">
                      {selectedMatch.stockQty > 0
                        ? `${selectedMatch.stockQty} in stock`
                        : "Out of stock"}
                    </div>
                    {onAddToCart && (
                      <button
                        type="button"
                        data-testid="studio-3d-part-add-cart"
                        disabled={selectedMatch.stockQty <= 0}
                        onClick={() => onAddToCart(selectedMatch, 1)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-primary py-1.5 text-xs font-semibold text-primary-fg hover:opacity-90 disabled:opacity-50"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        Add to cart
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="text-[11px] text-muted">Not sold by us yet</div>
                )}
              </div>
            </div>
          )}

          <div className="pointer-events-none absolute bottom-2 left-3 rounded-full border border-border bg-surface/90 px-2.5 py-1 text-[10px] text-muted">
            {CONCEPT_MODEL_LABEL}
          </div>
        </div>

        {/* Sliders footer */}
        <div className="flex flex-wrap items-center gap-6 border-t border-border px-4 py-2.5 text-xs">
          <label className="flex items-center gap-2">
            <span className="text-muted">Exploded view</span>
            <input
              type="range"
              data-testid="studio-3d-explode-slider"
              min={0}
              max={100}
              value={exploded}
              onChange={(e) => setExploded(Number(e.target.value))}
              className="w-28"
            />
            <span className="w-8 font-mono text-[11px]">{exploded}%</span>
          </label>

          {spec.animations.length > 0 && (
            <label className="flex items-center gap-2">
              <span className="text-muted">Speed</span>
              <input
                type="range"
                data-testid="studio-3d-speed-slider"
                min={0.2}
                max={3}
                step={0.1}
                value={animSpeed}
                onChange={(e) => setAnimSpeed(Number(e.target.value))}
                className="w-24"
              />
              <span className="w-8 font-mono text-[11px]">{animSpeed.toFixed(1)}×</span>
            </label>
          )}
        </div>
      </div>

      {/* Advanced read-only code */}
      <div>
        <button
          type="button"
          data-testid="studio-3d-toggle-code"
          onClick={() => setShowCode((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-foreground"
        >
          {showCode ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          Advanced: View validated builder code
        </button>
        {showCode && (
          <pre
            data-testid="studio-3d-code"
            className="mt-2 max-h-60 overflow-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px]"
          >
            {code}
          </pre>
        )}
      </div>
    </div>
  );
}
