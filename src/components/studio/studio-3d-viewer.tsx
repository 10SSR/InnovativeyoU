"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  EyeOff,
  HelpCircle,
  Layers,
  Maximize,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Scissors,
  ShoppingCart,
  Tag,
  X,
} from "lucide-react";
import { CONCEPT_MODEL_LABEL } from "@/lib/studio/config";
import type { DesignSpec } from "@/lib/studio/spec-schema";
import type { CatalogueMatch } from "@/lib/studio/parts/types";
import { getEstimatedMassG } from "@/lib/studio/parts/drone-and-robot-pack";
import {
  applyDisplayMode,
  buildSceneFromSpec,
  computeAutoFrameCamera,
  disposeDirectBuiltScene,
  type DirectBuiltScene,
  type DirectSceneCheckReport,
  type DisplayMode,
} from "@/lib/studio/direct-assembler";
import { formatINR } from "@/lib/utils/format";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";

interface Studio3DViewerProps {
  spec: DesignSpec;
  code?: string | null;
  catalogueByKey: Record<string, CatalogueMatch | null>;
  isPartial?: boolean;
  theme?: "light" | "dark";
  selectedPartId?: string | null;
  hiddenPartIds?: Set<string>;
  isolatedPartId?: string | null;
  onSelectPart?: (partId: string | null) => void;
  onToggleHidePart?: (partId: string) => void;
  onAddToCart?: (match: CatalogueMatch, qty: number) => void;
  onCaptureThumbnail?: (dataUrl: string) => void;
  onBackToDrawing?: () => void;
  onReportChange?: (report: DirectSceneCheckReport) => void;
  rebuildNonce?: number;
}

interface ProjectedLabel {
  partId: string;
  text: string;
  x: number;
  y: number;
  visible: boolean;
}

type PresetView = "front" | "back" | "left" | "right" | "top" | "bottom" | "iso";

const VIEW_DIRS: Record<PresetView, [number, number, number]> = {
  front: [0, 0.05, 1],
  back: [0, 0.05, -1],
  right: [1, 0.05, 0],
  left: [-1, 0.05, 0],
  top: [0, 1, 0.01],
  bottom: [0, -1, 0.01],
  iso: [0.76, 0.54, 0.82],
};

export function Studio3DViewer({
  spec,
  code = null,
  catalogueByKey,
  isPartial = false,
  theme = "dark",
  selectedPartId = null,
  hiddenPartIds,
  isolatedPartId = null,
  onSelectPart,
  onToggleHidePart,
  onAddToCart,
  onCaptureThumbnail,
  onBackToDrawing,
  onReportChange,
  rebuildNonce = 0,
}: Studio3DViewerProps) {
  const isShopLive = useIsShopLive();
  const mountRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | THREE.OrthographicCamera | null>(null);
  const perspRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orthoRef = useRef<THREE.OrthographicCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const builtRef = useRef<DirectBuiltScene | null>(null);
  const clipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, -1, 0), 5000));

  const [report, setReport] = useState<DirectSceneCheckReport | null>(null);
  const [displayMode, setDisplayMode] = useState<DisplayMode>("shaded-edges");
  const [projection, setProjection] = useState<"perspective" | "ortho">("perspective");
  const [showLabels, setShowLabels] = useState(true);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [playing, setPlaying] = useState(() => {
    if (typeof window === "undefined") return true;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [animSpeed, setAnimSpeed] = useState(1.0);
  const [exploded, setExploded] = useState(0);
  const [sectionAxis, setSectionAxis] = useState<"off" | "x" | "y" | "z">("off");
  const [sectionPercent, setSectionPercent] = useState(50);
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<THREE.Vector3[]>([]);
  const [measureDistanceMm, setMeasureDistanceMm] = useState<number | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [buildTimeMs, setBuildTimeMs] = useState<number>(0);

  const playingRef = useRef(playing);
  const speedRef = useRef(animSpeed);
  const explodedRef = useRef(exploded);
  const measureModeRef = useRef(measureMode);
  const projRef = useRef(projection);

  useEffect(() => {
    playingRef.current = playing;
    speedRef.current = animSpeed;
    explodedRef.current = exploded;
    measureModeRef.current = measureMode;
    projRef.current = projection;
  }, [playing, animSpeed, exploded, measureMode, projection]);

  const effectiveHiddenKey = useMemo(() => {
    const arr = hiddenPartIds ? Array.from(hiddenPartIds).sort() : [];
    return `${arr.join(",")}|${isolatedPartId ?? ""}`;
  }, [hiddenPartIds, isolatedPartId]);

  useEffect(() => {
    if (spec.parts.length === 0) return;
    const el = mountRef.current;
    if (!el) return;

    const width = el.clientWidth || 760;
    const height = 520;
    const startMs = performance.now();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme === "dark" ? "#0b0e14" : "#eef2f6");

    // Direct deterministic assembly (NO AI required, 100% reliable)
    const built = buildSceneFromSpec(spec, {
      includeEdges: true,
      edgeAngleDeg: 28,
    });
    builtRef.current = built;
    scene.add(built.rootGroup);
    applyDisplayMode(built, displayMode);
    setBuildTimeMs(Math.round(performance.now() - startMs));
    setReport(built.report);
    onReportChange?.(built.report);

    const bounds = built.report.bounds;
    const center = new THREE.Vector3(...bounds.center);
    const frame = computeAutoFrameCamera(bounds, 42, width / height, VIEW_DIRS.iso, 1.32);

    const persp = new THREE.PerspectiveCamera(42, width / height, 1, Math.max(8000, frame.distance * 8));
    persp.position.set(...frame.position);
    perspRef.current = persp;

    const halfH = Math.max(60, Math.hypot(...bounds.size) * 0.68);
    const aspect = width / height;
    const ortho = new THREE.OrthographicCamera(
      -halfH * aspect,
      halfH * aspect,
      halfH,
      -halfH,
      -5000,
      5000
    );
    ortho.position.set(...frame.position);
    orthoRef.current = ortho;

    const activeCam = projection === "ortho" ? ortho : persp;
    cameraRef.current = activeCam;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    el.innerHTML = "";
    el.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(activeCam, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.copy(center);
    controls.update();
    controlsRef.current = controls;

    // Studio lighting: hemisphere + key with shadow + cool rim fill
    scene.add(new THREE.HemisphereLight(0xf8fafc, theme === "dark" ? 0x1e293b : 0xcbd5e1, 0.95));
    const key = new THREE.DirectionalLight(0xfffbeb, 1.45);
    key.position.set(center.x + 260, center.y + 380, center.z + 240);
    key.castShadow = true;
    key.shadow.mapSize.width = 1024;
    key.shadow.mapSize.height = 1024;
    const sh = Math.max(200, Math.max(...bounds.size) * 1.1);
    key.shadow.camera.left = -sh;
    key.shadow.camera.right = sh;
    key.shadow.camera.top = sh;
    key.shadow.camera.bottom = -sh;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rim.position.set(center.x - 240, center.y + 160, center.z - 260);
    scene.add(rim);

    // Subtle ground grid + axes gizmo + shadow receiver
    const gridSpan = Math.max(400, Math.hypot(...bounds.size) * 2.4);
    const gridY = Math.min(0, bounds.min[1]);
    const grid = new THREE.GridHelper(
      gridSpan,
      24,
      theme === "dark" ? 0xe8b04a : 0x3b5bff,
      theme === "dark" ? 0x262b33 : 0xcbd5e1
    );
    grid.position.y = gridY;
    scene.add(grid);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(gridSpan, gridSpan),
      new THREE.ShadowMaterial({ opacity: theme === "dark" ? 0.35 : 0.16 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = gridY + 0.05;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const axes = new THREE.AxesHelper(Math.max(40, Math.min(...bounds.size) * 0.45));
    axes.position.set(bounds.min[0] - 12, gridY + 0.2, bounds.min[2] - 12);
    scene.add(axes);

    // Apply initial visibility
    for (const [pid, obj] of built.partObjects.entries()) {
      const hiddenByTree = hiddenPartIds?.has(pid) ?? false;
      const hiddenByIso = isolatedPartId !== null && isolatedPartId !== pid;
      obj.visible = !hiddenByTree && !hiddenByIso;
    }

    // Initial render & thumbnail capture
    renderer.render(scene, activeCam);
    if (onCaptureThumbnail) {
      try {
        const thumb = renderer.domElement.toDataURL("image/png");
        if (thumb.startsWith("data:image/png")) onCaptureThumbnail(thumb);
      } catch {
        // Ignore capture failure
      }
    }

    // Raycast click: select part OR measure distance
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handleClick = (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      const cam = cameraRef.current ?? persp;
      raycaster.setFromCamera(pointer, cam);
      const hits = raycaster.intersectObjects(built.rootGroup.children, true);
      const hit = hits.find((h) => h.object instanceof THREE.Mesh && h.object.visible);
      if (!hit) return;

      if (measureModeRef.current) {
        const pt = hit.point.clone();
        setMeasurePoints((prev) => {
          if (prev.length === 1) {
            const d = prev[0]!.distanceTo(pt);
            setMeasureDistanceMm(Number(d.toFixed(1)));
            return [prev[0]!, pt];
          }
          setMeasureDistanceMm(null);
          return [pt];
        });
        return;
      }

      const hitPartId = hit.object?.userData?.partId as string | undefined;
      if (hitPartId && onSelectPart) onSelectPart(hitPartId);
    };
    renderer.domElement.addEventListener("click", handleClick);

    const handleResize = () => {
      if (!mountRef.current) return;
      const nw = mountRef.current.clientWidth || 760;
      persp.aspect = nw / height;
      persp.updateProjectionMatrix();
      const a = nw / height;
      ortho.left = -halfH * a;
      ortho.right = halfH * a;
      ortho.updateProjectionMatrix();
      renderer.setSize(nw, height);
    };
    window.addEventListener("resize", handleResize);

    // Render loop paused when tab hidden
    let rafId = 0;
    let t = 0;
    let lastTime = performance.now();
    let lastLabelUpdate = 0;
    // Precompute base quaternions so world-axis rotations (e.g. car wheels with Y=90° and axis="z")
    // spin cleanly in place around their mounted axle instead of flipping under Euler order XYZ.
    const baseQuats = new Map<string, THREE.Quaternion>();
    for (const [partId, br] of built.baseRotations.entries()) {
      baseQuats.set(partId, new THREE.Quaternion().setFromEuler(br));
    }
    const worldAxes: Record<"x" | "y" | "z", THREE.Vector3> = {
      x: new THREE.Vector3(1, 0, 0),
      y: new THREE.Vector3(0, 1, 0),
      z: new THREE.Vector3(0, 0, 1),
    };
    const deltaQuat = new THREE.Quaternion();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) {
        lastTime = now;
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Smart exploded view offsets (props up, motors outward, stack up)
      const exp = explodedRef.current / 100;
      for (const [partId, obj] of built.partObjects.entries()) {
        const bp = built.basePositions.get(partId);
        if (!bp) continue;
        const key = String(obj.userData?.libraryKey ?? "");
        const dirVec = bp.clone().sub(center);
        if (key === "propeller") {
          obj.position.set(bp.x + dirVec.x * exp * 0.4, bp.y + exp * 70, bp.z + dirVec.z * exp * 0.4);
        } else if (key === "battery_lipo" || key === "battery_strap") {
          obj.position.set(bp.x, bp.y + exp * 58, bp.z);
        } else if (key === "flight_controller_board") {
          obj.position.set(bp.x, bp.y + exp * 32, bp.z);
        } else if (key === "esc_4in1") {
          obj.position.set(bp.x, bp.y + exp * 16, bp.z);
        } else {
          obj.position.copy(bp).addScaledVector(dirVec, exp * 0.75);
        }
      }

      // Animations (world-axis quaternion multiplication prevents gimbal flipping)
      if (playingRef.current) {
        t += dt * speedRef.current;
        for (const anim of built.animations) {
          for (const targetId of anim.targets) {
            const obj = built.partObjects.get(targetId);
            const bq = baseQuats.get(targetId);
            if (!obj || !bq) continue;
            if (anim.kind === "rotate") {
              deltaQuat.setFromAxisAngle(worldAxes[anim.axis], t * anim.speed * 1.4);
              obj.quaternion.copy(deltaQuat).multiply(bq);
            } else if (anim.kind === "oscillate") {
              deltaQuat.setFromAxisAngle(worldAxes[anim.axis], Math.sin(t * anim.speed * 2) * 0.42);
              obj.quaternion.copy(deltaQuat).multiply(bq);
            } else if (anim.kind === "bob") {
              obj.position.y += Math.sin(t * anim.speed * 2) * 5;
            }
          }
        }
      }

      const cam = cameraRef.current ?? persp;
      controls.update();
      renderer.render(scene, cam);

      if (now - lastLabelUpdate > 90) {
        lastLabelUpdate = now;
        const rectW = renderer.domElement.clientWidth || width;
        const nextLabels: ProjectedLabel[] = [];
        for (const lbl of built.labels) {
          const obj = built.partObjects.get(lbl.partId);
          if (!obj || !obj.visible) continue;
          const v = new THREE.Vector3();
          obj.getWorldPosition(v);
          v.y += 12;
          v.project(cam);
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
      disposeDirectBuiltScene(built);
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec, theme, rebuildNonce, effectiveHiddenKey]);

  // Apply display mode live without rebuilding scene
  useEffect(() => {
    if (builtRef.current) applyDisplayMode(builtRef.current, displayMode);
  }, [displayMode]);

  // Apply section plane live
  useEffect(() => {
    const renderer = rendererRef.current;
    const built = builtRef.current;
    if (!renderer || !built) return;

    if (sectionAxis === "off") {
      renderer.clippingPlanes = [];
      return;
    }
    const b = built.report.bounds;
    const t = sectionPercent / 100;
    const plane = clipPlaneRef.current;
    if (sectionAxis === "x") {
      const cutX = b.min[0] + b.size[0] * t;
      plane.set(new THREE.Vector3(-1, 0, 0), cutX);
    } else if (sectionAxis === "y") {
      const cutY = b.min[1] + b.size[1] * t;
      plane.set(new THREE.Vector3(0, -1, 0), cutY);
    } else {
      const cutZ = b.min[2] + b.size[2] * t;
      plane.set(new THREE.Vector3(0, 0, -1), cutZ);
    }
    renderer.clippingPlanes = [plane];
  }, [sectionAxis, sectionPercent]);

  // Switch Perspective <-> Orthographic camera
  useEffect(() => {
    const persp = perspRef.current;
    const ortho = orthoRef.current;
    const controls = controlsRef.current;
    if (!persp || !ortho || !controls) return;
    const targetCam = projection === "ortho" ? ortho : persp;
    const prevCam = cameraRef.current ?? persp;
    targetCam.position.copy(prevCam.position);
    targetCam.quaternion.copy(prevCam.quaternion);
    cameraRef.current = targetCam;
    controls.object = targetCam;
    controls.update();
  }, [projection]);

  const setPresetView = (view: PresetView) => {
    const cam = cameraRef.current;
    const controls = controlsRef.current;
    const built = builtRef.current;
    if (!cam || !controls || !built) return;
    const el = mountRef.current;
    const aspect = el ? (el.clientWidth || 760) / 520 : 1.44;
    const frame = computeAutoFrameCamera(built.report.bounds, 42, aspect, VIEW_DIRS[view], 1.28);
    cam.position.set(...frame.position);
    controls.target.set(...frame.target);
    controls.update();
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === "f" || e.key === "F" || e.key === "r" || e.key === "R") setPresetView("iso");
      else if (e.key === "1") setPresetView("front");
      else if (e.key === "2") setPresetView("top");
      else if (e.key === "3") setPresetView("right");
      else if (e.key === "4") setPresetView("back");
      else if (e.key === "5") setPresetView("left");
      else if (e.key === "6") setPresetView("bottom");
      else if (e.key === "l" || e.key === "L") setShowLabels((v) => !v);
      else if (e.key === "m" || e.key === "M") setMeasureMode((v) => !v);
      else if (e.key === " ") {
        e.preventDefault();
        setPlaying((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const fileBase = spec.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "concept";

  const handleExportGlb = () => {
    const built = builtRef.current;
    if (!built) return;
    new GLTFExporter().parse(
      built.rootGroup,
      (res) => {
        const blob =
          res instanceof ArrayBuffer
            ? new Blob([res], { type: "model/gltf-binary" })
            : new Blob([JSON.stringify(res)], { type: "model/gltf+json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${fileBase}.glb`;
        a.click();
        URL.revokeObjectURL(url);
      },
      () => {},
      { binary: true }
    );
  };

  const handleExportStl = (onlySelected = false) => {
    const built = builtRef.current;
    if (!built) return;
    const target =
      onlySelected && selectedPartId ? built.partObjects.get(selectedPartId) : built.rootGroup;
    if (!target) return;
    const stlText = new STLExporter().parse(target);
    const blob = new Blob([stlText], { type: "model/stl" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileBase}${onlySelected && selectedPartId ? `-${selectedPartId}` : ""}.stl`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportObj = () => {
    const built = builtRef.current;
    if (!built) return;
    const objText = new OBJExporter().parse(built.rootGroup);
    const blob = new Blob([objText], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileBase}.obj`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedPart = spec.parts.find((p) => p.id === selectedPartId) ?? null;
  const selectedMatch = selectedPart ? catalogueByKey[selectedPart.libraryKey] ?? null : null;

  if (spec.parts.length === 0) {
    return (
      <div
        data-testid="studio-3d-empty"
        className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-surface p-8 text-center"
      >
        <AlertTriangle className="h-8 w-8 text-amber-400" />
        <h3 className="text-base font-semibold">This design has no parts yet</h3>
        <p className="max-w-md text-xs text-muted">
          Add parts or return to the 2D drawing sheet / concept editor to generate a valid layout.
        </p>
        {onBackToDrawing && (
          <button
            type="button"
            data-testid="studio-3d-empty-back"
            onClick={onBackToDrawing}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-fg hover:opacity-90"
          >
            <Layers className="h-3.5 w-3.5" />
            Back to drawing
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="studio-3d-viewer">
      {/* Honest status banner above viewer */}
      <div
        data-testid="studio-3d-status-banner"
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
          report?.status === "ready"
            ? "border-green-500/30 bg-green-500/10 text-green-300"
            : report?.status === "empty"
              ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
              : "border-amber-500/30 bg-amber-500/10 text-amber-200"
        }`}
      >
        <div className="flex items-center gap-2">
          {report?.status === "ready" ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" />
          )}
          <span>
            {report
              ? report.status === "ready"
                ? `Ready — ${report.meshCount} meshes · ${spec.parts.length} parts · ${report.triangleCount.toLocaleString()} tris (built in ${buildTimeMs} ms)`
                : report.checks.find((c) => !c.passed)?.detail ?? "Some scene checks reported warnings."
              : "Assembling 3D model…"}
            {report && report.fallbackPartIds.length > 0
              ? ` · Fallback box used for: ${report.fallbackPartIds.join(", ")}`
              : ""}
          </span>
        </div>
        {onBackToDrawing && (
          <button
            type="button"
            data-testid="studio-3d-back-2d"
            onClick={onBackToDrawing}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-muted/10"
          >
            <Layers className="h-3 w-3" /> Back to 2D
          </button>
        )}
      </div>

      <div className="flex flex-col rounded-2xl border border-border bg-surface overflow-hidden">
        {/* Toolbar row 1: views, projection, display mode */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-1">
            {(["front", "back", "left", "right", "top", "bottom", "iso"] as const).map((v) => (
              <button
                key={v}
                type="button"
                data-testid={`studio-3d-view-${v}`}
                onClick={() => setPresetView(v)}
                className="rounded-full border border-border px-2 py-1 text-[11px] capitalize hover:bg-muted/10"
              >
                {v}
              </button>
            ))}
            <button
              type="button"
              data-testid="studio-3d-reset"
              title="Zoom to fit (F)"
              onClick={() => setPresetView("iso")}
              className="rounded-full border border-border p-1.5 hover:bg-muted/10"
              aria-label="Zoom to fit"
            >
              <Maximize className="h-3 w-3" />
            </button>
            <button
              type="button"
              data-testid="studio-3d-projection-toggle"
              onClick={() => setProjection((p) => (p === "perspective" ? "ortho" : "perspective"))}
              className="rounded-full border border-border px-2.5 py-1 text-[11px] hover:bg-muted/10"
            >
              {projection === "perspective" ? "Persp" : "Ortho"}
            </button>
            <select
              aria-label="Display mode"
              data-testid="studio-3d-display-mode"
              value={displayMode}
              onChange={(e) => setDisplayMode(e.target.value as DisplayMode)}
              className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px]"
            >
              <option value="shaded-edges">Shaded + edges</option>
              <option value="shaded">Shaded</option>
              <option value="wireframe">Wireframe</option>
              <option value="hidden-line">Hidden line</option>
              <option value="x-ray">X-ray</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              data-testid="studio-3d-toggle-labels"
              onClick={() => setShowLabels((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] ${
                showLabels ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted"
              }`}
            >
              <Tag className="h-3 w-3" /> Labels
            </button>
            <button
              type="button"
              data-testid="studio-3d-measure-toggle"
              onClick={() => {
                setMeasureMode((v) => !v);
                setMeasurePoints([]);
                setMeasureDistanceMm(null);
              }}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] ${
                measureMode ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted"
              }`}
            >
              <Ruler className="h-3 w-3" /> Measure
            </button>
            {spec.animations.length > 0 && (
              <button
                type="button"
                data-testid="studio-3d-play-toggle"
                onClick={() => setPlaying((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px] hover:bg-muted/10"
              >
                {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {playing ? "Pause" : "Play"}
              </button>
            )}
            {onCaptureThumbnail && (
              <button
                type="button"
                data-testid="studio-3d-save-thumb"
                onClick={() => {
                  const dataUrl = rendererRef.current?.domElement.toDataURL("image/png");
                  if (dataUrl) onCaptureThumbnail(dataUrl);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px] hover:bg-muted/10"
              >
                <Camera className="h-3 w-3" /> Thumb
              </button>
            )}
            <button type="button" data-testid="studio-3d-export-glb" onClick={handleExportGlb} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px] hover:bg-muted/10">
              <Download className="h-3 w-3" /> GLB
            </button>
            <button type="button" data-testid="studio-3d-export-stl" onClick={() => handleExportStl(false)} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px] hover:bg-muted/10">
              <Download className="h-3 w-3" /> STL
            </button>
            <button type="button" data-testid="studio-3d-export-obj" onClick={handleExportObj} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px] hover:bg-muted/10">
              OBJ
            </button>
            <button
              type="button"
              data-testid="studio-3d-help-toggle"
              aria-label="Keyboard shortcuts"
              onClick={() => setShowHelp((v) => !v)}
              className="rounded-full border border-border p-1.5 hover:bg-muted/10"
            >
              <HelpCircle className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Viewport */}
        <div className="relative h-[520px] w-full overflow-hidden">
          <div ref={mountRef} className="h-full w-full" />

          {isPartial && (
            <div className="absolute top-3 left-3 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[11px] font-medium text-amber-300">
              Direct assembly active (Enhance build partial)
            </div>
          )}

          {measureMode && (
            <div
              data-testid="studio-3d-measure-readout"
              className="absolute top-3 left-3 rounded-xl border border-primary/40 bg-surface/95 px-3 py-2 text-xs shadow"
            >
              {measureDistanceMm !== null ? (
                <span>
                  Distance: <strong className="font-mono">≈ {measureDistanceMm} mm</strong> (approximate)
                </span>
              ) : (
                <span className="text-muted">
                  Click {measurePoints.length === 0 ? "first" : "second"} point on the model to measure…
                </span>
              )}
            </div>
          )}

          {showHelp && (
            <div
              data-testid="studio-3d-help-dialog"
              className="absolute left-3 top-14 z-20 w-64 rounded-2xl border border-border bg-surface/95 p-3.5 text-xs shadow-xl backdrop-blur"
            >
              <div className="mb-2 flex items-center justify-between font-semibold">
                <span>Shortcuts</span>
                <button type="button" onClick={() => setShowHelp(false)}><X className="h-3.5 w-3.5" /></button>
              </div>
              <ul className="space-y-1 text-[11px] text-muted">
                <li><kbd className="font-mono text-foreground">1–6</kbd> Front / Top / Right / Back / Left / Bottom</li>
                <li><kbd className="font-mono text-foreground">F / R</kbd> Zoom to fit / Iso</li>
                <li><kbd className="font-mono text-foreground">Space</kbd> Play / Pause animation</li>
                <li><kbd className="font-mono text-foreground">L</kbd> Toggle labels</li>
                <li><kbd className="font-mono text-foreground">M</kbd> Toggle measure tool</li>
              </ul>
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

          {/* Selected Part Properties Card */}
          {selectedPart && (
            <div
              data-testid="studio-3d-part-card"
              className="absolute right-3 top-3 w-64 rounded-2xl border border-border bg-surface/95 p-3.5 text-xs shadow-lg backdrop-blur"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{selectedPart.label}</div>
                  <div className="text-[11px] text-muted capitalize">{selectedPart.role} · {selectedPart.libraryKey}</div>
                </div>
                <button type="button" aria-label="Close part card" onClick={() => onSelectPart?.(null)} className="rounded-full p-1 hover:bg-muted/10">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2 font-mono text-[11px] text-muted">
                ≈ {Math.round(selectedPart.size[0])}×{Math.round(selectedPart.size[1])}×{Math.round(selectedPart.size[2])} mm · ≈ {getEstimatedMassG(selectedPart.libraryKey)} g
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {onToggleHidePart && (
                  <button
                    type="button"
                    data-testid="studio-3d-part-hide"
                    onClick={() => onToggleHidePart(selectedPart.id)}
                    className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] hover:bg-muted/10"
                  >
                    <EyeOff className="h-3 w-3" /> Hide
                  </button>
                )}
                <button
                  type="button"
                  data-testid="studio-3d-part-export-stl"
                  onClick={() => handleExportStl(true)}
                  className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] hover:bg-muted/10"
                >
                  <Download className="h-3 w-3" /> Part STL
                </button>
              </div>
              <div className="mt-3 border-t border-border pt-2.5">
                {selectedMatch ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px]">{selectedMatch.sku}</span>
                      <span className="font-semibold">
                        {isShopLive ? formatINR(selectedMatch.pricePaise) : "Coming soon"}
                      </span>
                    </div>
                    {isShopLive && onAddToCart && (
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

        {/* Sliders footer: Explode, Section plane, Animation speed */}
        <div className="flex flex-wrap items-center gap-4 border-t border-border px-4 py-2.5 text-xs">
          <label className="flex items-center gap-2">
            <span className="text-muted">Explode</span>
            <input
              type="range"
              data-testid="studio-3d-explode-slider"
              min={0}
              max={100}
              value={exploded}
              onChange={(e) => setExploded(Number(e.target.value))}
              className="w-24"
            />
            <span className="w-8 font-mono text-[11px]">{exploded}%</span>
          </label>

          <div className="flex items-center gap-1.5">
            <Scissors className="h-3 w-3 text-muted" />
            <span className="text-muted">Section</span>
            <select
              aria-label="Section plane axis"
              data-testid="studio-3d-section-axis"
              value={sectionAxis}
              onChange={(e) => setSectionAxis(e.target.value as "off" | "x" | "y" | "z")}
              className="rounded-full border border-border bg-background px-2 py-0.5 text-[11px]"
            >
              <option value="off">Off</option>
              <option value="x">X</option>
              <option value="y">Y</option>
              <option value="z">Z</option>
            </select>
            {sectionAxis !== "off" && (
              <input
                type="range"
                data-testid="studio-3d-section-slider"
                min={5}
                max={95}
                value={sectionPercent}
                onChange={(e) => setSectionPercent(Number(e.target.value))}
                className="w-20"
              />
            )}
          </div>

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
                className="w-20"
              />
              <span className="w-8 font-mono text-[11px]">{animSpeed.toFixed(1)}×</span>
            </label>
          )}
          <button
            type="button"
            data-testid="studio-3d-reset-controls"
            onClick={() => {
              setExploded(0);
              setSectionAxis("off");
              setPresetView("iso");
            }}
            className="ml-auto inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] hover:bg-muted/10"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
        </div>
      </div>

      {code && (
        <div>
          <button
            type="button"
            data-testid="studio-3d-toggle-code"
            onClick={() => setShowCode((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-foreground"
          >
            {showCode ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Advanced: View optional AI Enhance code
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
      )}
    </div>
  );
}
