"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import {
  AlertTriangle,
  Cable,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  Eye,
  EyeOff,
  GitCommitHorizontal,
  HelpCircle,
  Layers,
  Maximize,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Ruler,
  Scissors,
  ShoppingCart,
  Tag,
  Undo2,
  Wrench,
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
import {
  ASSEMBLY_GROUP_LABELS,
  buildAssemblyMetadata,
  computeExplosionPlan,
  countLabelOverlaps,
  layoutDeclutteredLabels,
  type AssemblyGroup,
  type ExplodableItem,
  type LabelMode,
  type PlacedLabel,
  type RawLabelCandidate,
} from "@/lib/studio/explode";
import {
  buildCheckedNetlist,
  getPartElectricalProfile,
  getTerminalWorldOffset,
  type NetlistWire,
} from "@/lib/studio/electronics";
import { WiringPanel } from "./wiring-panel";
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
  initialLabelMode?: LabelMode;
  initialDisplayMode?: DisplayMode;
  canUndoHide?: boolean;
  canRedoHide?: boolean;
  onUndoHide?: () => void;
  onRedoHide?: () => void;
  onShowAllHidden?: () => void;
  onSetHiddenPartIds?: (ids: string[]) => void;
  onViewStateChange?: (state: { xRay: boolean; labelMode: LabelMode }) => void;
  onSelectPart?: (partId: string | null) => void;
  onToggleHidePart?: (partId: string) => void;
  onAddToCart?: (match: CatalogueMatch, qty: number) => void;
  onCaptureThumbnail?: (dataUrl: string) => void;
  onBackToDrawing?: () => void;
  onReportChange?: (report: DirectSceneCheckReport) => void;
  rebuildNonce?: number;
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

function isObjectEffectivelyVisible(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

export function Studio3DViewer({
  spec,
  code = null,
  catalogueByKey,
  isPartial = false,
  theme = "dark",
  selectedPartId = null,
  hiddenPartIds,
  isolatedPartId = null,
  initialLabelMode,
  initialDisplayMode = "shaded-edges",
  canUndoHide = false,
  canRedoHide = false,
  onUndoHide,
  onRedoHide,
  onShowAllHidden,
  onSetHiddenPartIds,
  onViewStateChange,
  onSelectPart,
  onToggleHidePart,
  onAddToCart,
  onCaptureThumbnail,
  onBackToDrawing,
  onReportChange,
  rebuildNonce = 0,
}: Studio3DViewerProps) {
  const isShopLive = useIsShopLive();
  const rootRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | THREE.OrthographicCamera | null>(null);
  const perspRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orthoRef = useRef<THREE.OrthographicCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const builtRef = useRef<DirectBuiltScene | null>(null);
  const leaderGroupRef = useRef<THREE.Group | null>(null);
  const wireGroupRef = useRef<THREE.Group | null>(null);
  const clipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, -1, 0), 5000));
  const userDraggingRef = useRef(false);
  const pendingAutoFrameRef = useRef(false);
  const hoveredPartIdRef = useRef<string | null>(null);

  const defaultLabelMode: LabelMode =
    initialLabelMode ?? (spec.parts.length > 12 ? "selected" : "all");

  const [report, setReport] = useState<DirectSceneCheckReport | null>(null);
  const [displayMode, setDisplayMode] = useState<DisplayMode>(initialDisplayMode);
  const [projection, setProjection] = useState<"perspective" | "ortho">("perspective");
  const [labelMode, setLabelMode] = useState<LabelMode>(defaultLabelMode);
  const [placedLabels, setPlacedLabels] = useState<PlacedLabel[]>([]);
  const [playing, setPlaying] = useState(() => {
    if (typeof window === "undefined") return true;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [animSpeed, setAnimSpeed] = useState(1.0);
  const [exploded, setExploded] = useState(0);
  const [explodeGroup, setExplodeGroup] = useState<AssemblyGroup | "all">("all");
  const [showLeaderLines, setShowLeaderLines] = useState(true);
  const [wiringMode, setWiringMode] = useState(false);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [hideMode, setHideMode] = useState(false);
  const [exportScope, setExportScope] = useState<"all" | "visible">("all");
  const [sectionAxis, setSectionAxis] = useState<"off" | "x" | "y" | "z">("off");
  const [sectionPercent, setSectionPercent] = useState(50);
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<THREE.Vector3[]>([]);
  const [measureDistanceMm, setMeasureDistanceMm] = useState<number | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [buildTimeMs, setBuildTimeMs] = useState<number>(0);

  const assemblyMeta = useMemo(() => buildAssemblyMetadata(spec), [spec]);
  const netlist = useMemo(() => buildCheckedNetlist(spec), [spec]);
  const selectedWire = useMemo(
    () => netlist.wires.find((w) => w.id === selectedWireId) ?? null,
    [netlist, selectedWireId]
  );
  const wiringModeRef = useRef(wiringMode);
  const selectedWireIdRef = useRef(selectedWireId);
  const selectedPartIdRef2 = useRef(selectedPartId);
  useEffect(() => {
    wiringModeRef.current = wiringMode;
    pendingAutoFrameRef.current = true;
  }, [wiringMode]);
  useEffect(() => {
    selectedWireIdRef.current = selectedWireId;
  }, [selectedWireId]);
  useEffect(() => {
    selectedPartIdRef2.current = selectedPartId;
  }, [selectedPartId]);
  const availableGroups = useMemo(() => {
    const s = new Set<AssemblyGroup>();
    for (const m of assemblyMeta.values()) s.add(m.group);
    return Array.from(s);
  }, [assemblyMeta]);

  const hiddenCount = hiddenPartIds?.size ?? 0;
  const labelOverlapCount = useMemo(() => countLabelOverlaps(placedLabels), [placedLabels]);

  const playingRef = useRef(playing);
  const speedRef = useRef(animSpeed);
  const explodedRef = useRef(exploded);
  const explodeGroupRef = useRef<AssemblyGroup | "all">(explodeGroup);
  const showLeaderLinesRef = useRef(showLeaderLines);
  const labelModeRef = useRef<LabelMode>(labelMode);
  const selectedPartIdRef = useRef<string | null>(selectedPartId);
  const hideModeRef = useRef(hideMode);
  const measureModeRef = useRef(measureMode);
  const onToggleHidePartRef = useRef(onToggleHidePart);
  const onSelectPartRef = useRef(onSelectPart);

  useEffect(() => {
    playingRef.current = playing;
    speedRef.current = animSpeed;
    explodedRef.current = exploded;
    explodeGroupRef.current = explodeGroup;
    showLeaderLinesRef.current = showLeaderLines;
    labelModeRef.current = labelMode;
    selectedPartIdRef.current = selectedPartId;
    hideModeRef.current = hideMode;
    measureModeRef.current = measureMode;
    onToggleHidePartRef.current = onToggleHidePart;
    onSelectPartRef.current = onSelectPart;
  }, [
    playing,
    animSpeed,
    exploded,
    explodeGroup,
    showLeaderLines,
    labelMode,
    selectedPartId,
    hideMode,
    measureMode,
    onToggleHidePart,
    onSelectPart,
  ]);

  // Notify parent whenever persistent viewState changes
  useEffect(() => {
    onViewStateChange?.({ xRay: displayMode === "x-ray", labelMode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayMode, labelMode]);

  // Request smooth auto-frame when explode value or group changes
  useEffect(() => {
    pendingAutoFrameRef.current = true;
  }, [exploded, explodeGroup]);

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
    scene.background = new THREE.Color(theme === "dark" ? "#05070b" : "#eef2f6");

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

    // Precompute explodable item list with real local box dimensions
    const explodableItems: ExplodableItem[] = [];
    const tmpBox = new THREE.Box3();
    const tmpSize = new THREE.Vector3();
    for (const [partId, obj] of built.partObjects.entries()) {
      const bp = built.basePositions.get(partId);
      if (!bp) continue;
      tmpBox.setFromObject(obj);
      tmpBox.getSize(tmpSize);
      explodableItems.push({
        id: partId,
        basePos: [bp.x, bp.y, bp.z],
        size: [
          Math.max(4, Number.isFinite(tmpSize.x) ? tmpSize.x : 16),
          Math.max(4, Number.isFinite(tmpSize.y) ? tmpSize.y : 16),
          Math.max(4, Number.isFinite(tmpSize.z) ? tmpSize.z : 16),
        ],
      });
    }

    // Leader-lines group (dashed lines from each exploded part back to its assembled origin)
    const leaderGroup = new THREE.Group();
    leaderGroup.name = "explode-leader-lines";
    scene.add(leaderGroup);
    leaderGroupRef.current = leaderGroup;

    // 3D terminal-to-terminal routed cables group
    const wireGroup = new THREE.Group();
    wireGroup.name = "netlist-wires";
    scene.add(wireGroup);
    wireGroupRef.current = wireGroup;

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
    controls.addEventListener("start", () => {
      userDraggingRef.current = true;
    });
    controls.addEventListener("end", () => {
      userDraggingRef.current = false;
    });
    controlsRef.current = controls;

    // Studio lighting
    scene.add(new THREE.HemisphereLight(0xf8fafc, theme === "dark" ? 0x1e293b : 0xcbd5e1, 0.95));
    const key = new THREE.DirectionalLight(0xfffbeb, 1.45);
    key.position.set(center.x + 260, center.y + 380, center.z + 240);
    key.castShadow = true;
    key.shadow.mapSize.width = 1024;
    key.shadow.mapSize.height = 1024;
    const sh = Math.max(200, Math.max(...bounds.size) * 1.4);
    key.shadow.camera.left = -sh;
    key.shadow.camera.right = sh;
    key.shadow.camera.top = sh;
    key.shadow.camera.bottom = -sh;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rim.position.set(center.x - 240, center.y + 160, center.z - 260);
    scene.add(rim);

    // Subtle ground grid + axes gizmo
    const gridSpan = Math.max(400, Math.hypot(...bounds.size) * 2.4);
    const gridY = Math.min(0, bounds.min[1]);
    const grid = new THREE.GridHelper(
      gridSpan,
      24,
      theme === "dark" ? 0xe8b04a : 0x3b5bff,
      theme === "dark" ? 0x22262e : 0xcbd5e1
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

    // Hover highlight + click-through raycasting (ignores hidden parts & ancestors!)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const clearHoverEmissive = () => {
      const prevId = hoveredPartIdRef.current;
      if (!prevId) return;
      const obj = built.partObjects.get(prevId);
      if (obj) {
        obj.traverse((c) => {
          if (c instanceof THREE.Mesh && c.material instanceof THREE.MeshStandardMaterial) {
            c.material.emissive.setHex(0x000000);
          }
        });
      }
      hoveredPartIdRef.current = null;
    };

    const pickHit = (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      const cam = cameraRef.current ?? persp;
      raycaster.setFromCamera(pointer, cam);
      const wireHits = raycaster.intersectObjects(wireGroup.children, true);
      const firstWire = wireHits.find((h) => h.object instanceof THREE.Mesh && h.object.visible);
      if (firstWire && !hideModeRef.current && firstWire.object.userData?.wireId) {
        return firstWire;
      }
      const hits = raycaster.intersectObjects(built.rootGroup.children, true);
      return hits.find((h) => h.object instanceof THREE.Mesh && isObjectEffectivelyVisible(h.object)) ?? null;
    };

    const handlePointerMove = (ev: MouseEvent) => {
      if (!hideModeRef.current) {
        if (hoveredPartIdRef.current) clearHoverEmissive();
        return;
      }
      const hit = pickHit(ev);
      const hitId = (hit?.object?.userData?.partId as string | undefined) ?? null;
      if (hitId !== hoveredPartIdRef.current) {
        clearHoverEmissive();
        if (hitId) {
          hoveredPartIdRef.current = hitId;
          const obj = built.partObjects.get(hitId);
          obj?.traverse((c) => {
            if (c instanceof THREE.Mesh && c.material instanceof THREE.MeshStandardMaterial) {
              c.material.emissive.setHex(0x6b1d1d);
            }
          });
        }
      }
    };

    const handleClick = (ev: MouseEvent) => {
      const hit = pickHit(ev);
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

      if (hit.object?.userData?.wireId && !hideModeRef.current) {
        setSelectedWireId(String(hit.object.userData.wireId));
        return;
      }

      const hitPartId = hit.object?.userData?.partId as string | undefined;
      if (!hitPartId) return;

      if (hideModeRef.current) {
        clearHoverEmissive();
        onToggleHidePartRef.current?.(hitPartId);
        return;
      }

      onSelectPartRef.current?.(hitPartId);
    };

    renderer.domElement.addEventListener("pointermove", handlePointerMove);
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
      pendingAutoFrameRef.current = true;
    };
    window.addEventListener("resize", handleResize);

    // Precompute base quaternions for clean world-axis animation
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

    // Leader line material reused across frames
    const leaderMat = new THREE.LineDashedMaterial({
      color: theme === "dark" ? 0xe8b04a : 0x2563eb,
      dashSize: 6,
      gapSize: 4,
      transparent: true,
      opacity: 0.72,
    });
    const disposeLeaderLines = () => {
      while (leaderGroup.children.length > 0) {
        const child = leaderGroup.children.pop()!;
        if (child instanceof THREE.Line) {
          child.geometry.dispose();
        }
      }
    };

    const disposeWires = () => {
      while (wireGroup.children.length > 0) {
        const child = wireGroup.children.pop()!;
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
          else child.material.dispose();
        }
      }
    };

    const specPartById = new Map(spec.parts.map((p) => [p.id, p]));
    const electronicIds = new Set(netlist.electronicPartIds);

    // Precompute flat Wiring view layout positions (spread neatly on y = 16 grid)
    const wiringPositions = new Map<string, THREE.Vector3>();
    const eList = Array.from(electronicIds);
    const wCols = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(Math.max(1, eList.length)))));
    eList.forEach((pid, idx) => {
      const col = idx % wCols;
      const row = Math.floor(idx / wCols);
      const x = (col - (wCols - 1) / 2) * 98;
      const z = (row - Math.floor((eList.length - 1) / wCols) / 2) * 84;
      wiringPositions.set(pid, new THREE.Vector3(x, 16, z));
    });

    const rebuild3DWires = () => {
      disposeWires();
      const selW = selectedWireIdRef.current;
      const selP = selectedPartIdRef2.current;
      for (const w of netlist.wires) {
        const fromObj = built.partObjects.get(w.fromPartId);
        const toObj = built.partObjects.get(w.toPartId);
        if (!fromObj || !toObj || !fromObj.visible || !toObj.visible) continue;
        const fromPart = specPartById.get(w.fromPartId);
        const toPart = specPartById.get(w.toPartId);
        if (!fromPart || !toPart) continue;

        const fp = getPartElectricalProfile(fromPart.libraryKey, fromPart.label, fromPart.role);
        const tp = getPartElectricalProfile(toPart.libraryKey, toPart.label, toPart.role);
        const ft = fp.terminals.find((t) => t.name === w.fromTerminal) ?? fp.terminals[0];
        const tt = tp.terminals.find((t) => t.name === w.toTerminal) ?? tp.terminals[0];
        const fOff = ft ? getTerminalWorldOffset(fromPart.size, ft) : [0, 4, 0];
        const tOff = tt ? getTerminalWorldOffset(toPart.size, tt) : [0, 4, 0];

        const p0 = new THREE.Vector3(
          fromObj.position.x + fOff[0],
          fromObj.position.y + fOff[1],
          fromObj.position.z + fOff[2]
        );
        const p3 = new THREE.Vector3(
          toObj.position.x + tOff[0],
          toObj.position.y + tOff[1],
          toObj.position.z + tOff[2]
        );
        const arch = wiringModeRef.current ? 18 : 22;
        const p1 = new THREE.Vector3(
          p0.x + (p3.x - p0.x) * 0.25,
          Math.max(p0.y, p3.y) + arch,
          p0.z + (p3.z - p0.z) * 0.25
        );
        const p2 = new THREE.Vector3(
          p0.x + (p3.x - p0.x) * 0.75,
          Math.max(p0.y, p3.y) + arch,
          p0.z + (p3.z - p0.z) * 0.75
        );
        const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
        const highlighted =
          selW === w.id ||
          (selP != null && (w.fromPartId === selP || w.toPartId === selP));
        const dimmed = (selW != null || selP != null) && !highlighted;
        const radius = highlighted ? 1.85 : 1.1;
        const tubeGeo = new THREE.TubeGeometry(curve, 16, radius, 6, false);
        const colorHex = w.signalType === "ground" ? "#64748b" : w.colorHex;
        const mat = new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: highlighted ? colorHex : "#000000",
          emissiveIntensity: highlighted ? 0.55 : 0,
          roughness: 0.45,
          transparent: dimmed,
          opacity: dimmed ? 0.22 : 0.96,
        });
        const mesh = new THREE.Mesh(tubeGeo, mat);
        mesh.userData.wireId = w.id;
        mesh.userData.partId = w.fromPartId;
        wireGroup.add(mesh);
      }
    };

    let rafId = 0;
    let t = 0;
    let lastTime = performance.now();
    let lastLabelUpdate = 0;
    let lastExplodeSig = "";

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) {
        lastTime = now;
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Apply assembly-aware explosion plan OR flat Wiring view layout
      const expPct = explodedRef.current;
      const expGrp = explodeGroupRef.current;
      const showLeaders = showLeaderLinesRef.current;
      const isWiring = wiringModeRef.current;
      const explodeSig = `${expPct}|${expGrp}|${showLeaders ? 1 : 0}|${isWiring ? 1 : 0}|${selectedWireIdRef.current ?? ""}|${selectedPartIdRef2.current ?? ""}`;
      const planChanged = explodeSig !== lastExplodeSig;

      if (planChanged) {
        lastExplodeSig = explodeSig;
        disposeLeaderLines();

        if (isWiring) {
          for (const [partId, obj] of built.partObjects.entries()) {
            const wPos = wiringPositions.get(partId);
            if (wPos) {
              obj.position.copy(wPos);
            }
          }
        } else {
          const plan = computeExplosionPlan(spec, explodableItems, expPct, {
            activeGroups: expGrp === "all" ? "all" : [expGrp],
            metadata: assemblyMeta,
          });
          for (const [partId, obj] of built.partObjects.entries()) {
            const res = plan.results.get(partId);
            if (!res) continue;
            obj.position.set(res.targetPos[0], res.targetPos[1], res.targetPos[2]);

            // Build dashed leader line from assembled basePos to current exploded targetPos
            if (showLeaders && expPct > 0 && obj.visible) {
              const dist = Math.hypot(res.offset[0], res.offset[1], res.offset[2]);
              if (dist > 3) {
                const pts = [
                  new THREE.Vector3(res.basePos[0], res.basePos[1], res.basePos[2]),
                  new THREE.Vector3(res.targetPos[0], res.targetPos[1], res.targetPos[2]),
                ];
                const lGeo = new THREE.BufferGeometry().setFromPoints(pts);
                const line = new THREE.Line(lGeo, leaderMat);
                line.computeLineDistances();
                leaderGroup.add(line);
              }
            }
          }
        }

        // Rebuild terminal-to-terminal 3D cables so they follow Explode, Hide, Wiring & Highlight!
        rebuild3DWires();
      }

      // Smooth auto-frame when Explode changes (never while user is dragging)
      if (pendingAutoFrameRef.current && !userDraggingRef.current) {
        pendingAutoFrameRef.current = false;
        const visibleBox = new THREE.Box3();
        let anyVisible = false;
        for (const obj of built.partObjects.values()) {
          if (!obj.visible) continue;
          visibleBox.expandByObject(obj);
          anyVisible = true;
        }
        if (anyVisible && Number.isFinite(visibleBox.min.x)) {
          const vbMin: [number, number, number] = [visibleBox.min.x, visibleBox.min.y, visibleBox.min.z];
          const vbMax: [number, number, number] = [visibleBox.max.x, visibleBox.max.y, visibleBox.max.z];
          const vbCenter: [number, number, number] = [
            (vbMin[0] + vbMax[0]) / 2,
            (vbMin[1] + vbMax[1]) / 2,
            (vbMin[2] + vbMax[2]) / 2,
          ];
          const vbSize: [number, number, number] = [
            Math.max(10, vbMax[0] - vbMin[0]),
            Math.max(10, vbMax[1] - vbMin[1]),
            Math.max(10, vbMax[2] - vbMin[2]),
          ];
          const cam = cameraRef.current ?? persp;
          const dir = cam.position.clone().sub(controls.target).normalize();
          const elW = renderer.domElement.clientWidth || width;
          const nextFrame = computeAutoFrameCamera(
            { min: vbMin, max: vbMax, center: vbCenter, size: vbSize },
            42,
            elW / height,
            [dir.x || 0.76, dir.y || 0.54, dir.z || 0.82],
            expPct > 0 ? 1.26 : 1.18
          );
          cam.position.set(...nextFrame.position);
          controls.target.set(...nextFrame.target);
          controls.update();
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
              const resY = built.basePositions.get(targetId)?.y ?? obj.position.y;
              if (expPct === 0) {
                obj.position.y = resY + Math.sin(t * anim.speed * 2) * 5;
              }
            }
          }
        }
      }

      const cam = cameraRef.current ?? persp;
      controls.update();
      renderer.render(scene, cam);

      // Screen-space decluttered label projection
      if (now - lastLabelUpdate > 90 || planChanged) {
        lastLabelUpdate = now;
        const rectW = renderer.domElement.clientWidth || width;
        const mode = labelModeRef.current;
        if (mode === "off") {
          setPlacedLabels([]);
        } else {
          const candidates: RawLabelCandidate[] = [];
          for (const lbl of built.labels) {
            const obj = built.partObjects.get(lbl.partId);
            if (!obj || !obj.visible) continue;
            const v = new THREE.Vector3();
            obj.getWorldPosition(v);
            v.project(cam);
            if (v.z < -1 || v.z > 1) continue;
            const meta = assemblyMeta.get(lbl.partId);
            candidates.push({
              partId: lbl.partId,
              text: meta?.shortLabel ?? lbl.text,
              fullText: lbl.text,
              anchorX: (v.x * 0.5 + 0.5) * rectW,
              anchorY: (-v.y * 0.5 + 0.5) * height,
              priority: meta?.group === "electronics" || meta?.group === "power" ? 2 : 1,
            });
          }
          const placed = layoutDeclutteredLabels(candidates, {
            width: rectW,
            height,
            maxLabels: 12,
            mode,
            selectedPartId: selectedPartIdRef.current,
          });
          setPlacedLabels(placed);
        }
      }
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      renderer.domElement.removeEventListener("click", handleClick);
      disposeLeaderLines();
      leaderMat.dispose();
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

  // Keyboard shortcuts (Esc exits Hide mode without unhiding; Ctrl+Z/Shift+Z undo/redo hide when viewer focused)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === "Escape" && hideModeRef.current) {
        e.preventDefault();
        setHideMode(false);
        return;
      }
      const viewerFocused = rootRef.current?.contains(document.activeElement);
      if (viewerFocused && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) onRedoHide?.();
        else onUndoHide?.();
        return;
      }
      if (e.key === "f" || e.key === "F" || e.key === "r" || e.key === "R") setPresetView("iso");
      else if (e.key === "1") setPresetView("front");
      else if (e.key === "2") setPresetView("top");
      else if (e.key === "3") setPresetView("right");
      else if (e.key === "4") setPresetView("back");
      else if (e.key === "5") setPresetView("left");
      else if (e.key === "6") setPresetView("bottom");
      else if (e.key === "l" || e.key === "L") {
        setLabelMode((m) => (m === "off" ? "all" : m === "all" ? "selected" : "off"));
      } else if (e.key === "m" || e.key === "M") setMeasureMode((v) => !v);
      else if (e.key === "h" || e.key === "H") setHideMode((v) => !v);
      else if (e.key === " ") {
        e.preventDefault();
        setPlaying((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onUndoHide, onRedoHide]);

  const applyQuickView = (kind: "electronics" | "mechanical" | "wiring" | "xray" | "reset") => {
    if (kind === "reset") {
      setDisplayMode("shaded-edges");
      setExploded(0);
      setExplodeGroup("all");
      setSectionAxis("off");
      setHideMode(false);
      setWiringMode(false);
      setSelectedWireId(null);
      onShowAllHidden?.();
      setPresetView("iso");
      return;
    }
    if (kind === "xray") {
      setWiringMode(false);
      setDisplayMode((m) => (m === "x-ray" ? "shaded-edges" : "x-ray"));
      return;
    }
    const built = builtRef.current;
    if (!built || !onSetHiddenPartIds) return;
    const toHide: string[] = [];
    const eSet = new Set(netlist.electronicPartIds);
    for (const partId of built.partObjects.keys()) {
      // Exact ID lookup FIRST (fixes numeric suffix stripping bug like servo_1 / motor_1!)
      const meta = assemblyMeta.get(partId) ?? assemblyMeta.get(partId.replace(/_(L|R|\d+)$/, ""));
      const layer = meta?.layer ?? "body";
      if (kind === "electronics" || kind === "wiring") {
        if (!eSet.has(partId) && layer !== "electronics" && layer !== "wiring") {
          toHide.push(partId);
        }
      } else if (kind === "mechanical") {
        if (layer !== "mechanical") toHide.push(partId);
      }
    }
    setWiringMode(kind === "wiring");
    if (kind === "wiring") {
      setExploded(0);
    }
    onSetHiddenPartIds(toHide);
    pendingAutoFrameRef.current = true;
  };

  const fileBase = spec.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "concept";

  const getExportTarget = (onlySelected = false): THREE.Object3D | null => {
    const built = builtRef.current;
    if (!built) return null;
    if (onlySelected && selectedPartId) {
      return built.partObjects.get(selectedPartId) ?? null;
    }
    if (exportScope === "visible") {
      const g = new THREE.Group();
      for (const obj of built.partObjects.values()) {
        if (obj.visible) g.add(obj.clone(true));
      }
      return g;
    }
    return built.rootGroup;
  };

  const handleExportGlb = () => {
    const target = getExportTarget(false);
    if (!target) return;
    new GLTFExporter().parse(
      target,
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
    const target = getExportTarget(onlySelected);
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
    const target = getExportTarget(false);
    if (!target) return;
    const objText = new OBJExporter().parse(target);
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
    <div
      ref={rootRef}
      tabIndex={-1}
      className="space-y-3 outline-none"
      data-testid="studio-3d-viewer"
      data-exploded-pct={exploded}
      data-explode-group={explodeGroup}
      data-leader-lines={showLeaderLines ? "on" : "off"}
      data-hidden-count={hiddenCount}
      data-label-mode={labelMode}
      data-label-count={placedLabels.length}
      data-label-overlaps={labelOverlapCount}
      data-display-mode={displayMode}
      data-projection={projection}
      data-hide-mode={hideMode ? "on" : "off"}
      data-wiring-mode={wiringMode ? "on" : "off"}
      data-wire-count={netlist.wires.length}
      data-electronic-count={netlist.electronicPartIds.length}
      data-playing={playing ? "true" : "false"}
      data-section-axis={sectionAxis}
    >
      {/* Honest status banner */}
      <div
        data-testid="studio-3d-status-banner"
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
          report?.status === "ready"
            ? "border-green-500/40 bg-green-500/10 text-green-800 dark:text-green-300"
            : "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200"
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
          </span>
        </div>
      </div>

      <div className="flex flex-col rounded-2xl border border-border bg-surface overflow-hidden">
        {/* Toolbar row 1: views, projection, display mode, export */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-1">
            {(["front", "back", "left", "right", "top", "bottom", "iso"] as const).map((v) => (
              <button
                key={v}
                type="button"
                data-testid={`studio-3d-view-${v}`}
                onClick={() => setPresetView(v)}
                className="min-h-[32px] sm:min-h-[26px] rounded-full border border-border px-2 py-1 text-[11px] capitalize hover:bg-muted/10"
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
            <select
              aria-label="Label mode"
              data-testid="studio-3d-label-mode"
              data-feature-id="studio.3d.label-mode"
              value={labelMode}
              onChange={(e) => setLabelMode(e.target.value as LabelMode)}
              className="rounded-full border border-border bg-background px-2 py-1 text-[11px]"
            >
              <option value="all">Labels: All</option>
              <option value="selected">Labels: Selected</option>
              <option value="off">Labels: Off</option>
            </select>
            <button
              type="button"
              data-testid="studio-3d-measure-toggle"
              onClick={() => {
                setMeasureMode((v) => !v);
                setHideMode(false);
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
            <select
              aria-label="Export scope"
              data-testid="studio-3d-export-scope"
              data-feature-id="studio.3d.export-scope"
              value={exportScope}
              onChange={(e) => setExportScope(e.target.value as "all" | "visible")}
              className="rounded-full border border-border bg-background px-2 py-1 text-[11px]"
            >
              <option value="all">Export: Everything</option>
              <option value="visible">Export: Visible only</option>
            </select>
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

        {/* Toolbar row 2: Hide mode, Undo/Redo hide, Show all badge, Quick views */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-background/40 px-3 py-1.5 text-xs">
          <button
            type="button"
            data-testid="studio-3d-hide-mode"
            data-feature-id="studio.3d.hide-mode"
            title="Click parts in 3D to hide them (Esc exits without unhiding)"
            onClick={() => {
              setHideMode((v) => !v);
              setMeasureMode(false);
            }}
            className={`inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              hideMode ? "border-red-500/60 bg-red-500/15 text-red-300" : "border-border hover:bg-muted/10"
            }`}
          >
            <EyeOff className="h-3 w-3" /> Hide mode
          </button>
          <button
            type="button"
            data-testid="studio-3d-hide-undo"
            data-feature-id="studio.3d.hide-undo"
            disabled={!canUndoHide}
            onClick={onUndoHide}
            title="Restore last hidden part (Ctrl+Z when viewer focused)"
            className="inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px] hover:bg-muted/10 disabled:opacity-40"
          >
            <Undo2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            data-testid="studio-3d-hide-redo"
            data-feature-id="studio.3d.hide-redo"
            disabled={!canRedoHide}
            onClick={onRedoHide}
            title="Re-hide last restored part (Ctrl+Shift+Z)"
            className="inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px] hover:bg-muted/10 disabled:opacity-40"
          >
            <Redo2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            data-testid="studio-3d-show-all"
            data-feature-id="studio.3d.show-all"
            disabled={hiddenCount === 0}
            onClick={onShowAllHidden}
            className="inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] hover:bg-muted/10 disabled:opacity-40"
          >
            <Eye className="h-3 w-3" /> Show all
            {hiddenCount > 0 && (
              <span className="ml-0.5 rounded-full bg-primary/20 px-1.5 font-mono text-[10px] text-foreground">
                {hiddenCount} hidden
              </span>
            )}
          </button>

          <span className="mx-1 h-4 w-px bg-border" />

          <button
            type="button"
            data-testid="studio-3d-quick-electronics"
            data-feature-id="studio.3d.quick-electronics"
            onClick={() => applyQuickView("electronics")}
            className="inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] hover:bg-muted/10"
          >
            <Cpu className="h-3 w-3" /> Electronics only
          </button>
          <button
            type="button"
            data-testid="studio-3d-quick-wiring"
            data-feature-id="studio.3d.quick-wiring"
            onClick={() => applyQuickView("wiring")}
            className={`inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] ${
              wiringMode ? "border-primary bg-primary/15 text-foreground" : "border-border hover:bg-muted/10"
            }`}
          >
            <Cable className="h-3 w-3" /> Wiring view
          </button>
          <button
            type="button"
            data-testid="studio-3d-quick-mechanical"
            data-feature-id="studio.3d.quick-mechanical"
            onClick={() => applyQuickView("mechanical")}
            className="inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] hover:bg-muted/10"
          >
            <Wrench className="h-3 w-3" /> Mechanical only
          </button>
          <button
            type="button"
            data-testid="studio-3d-quick-xray"
            data-feature-id="studio.3d.quick-xray"
            onClick={() => applyQuickView("xray")}
            className={`inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] ${
              displayMode === "x-ray" ? "border-primary bg-primary/15 text-foreground" : "border-border hover:bg-muted/10"
            }`}
          >
            <Tag className="h-3 w-3" /> X-ray
          </button>
        </div>

        {/* Viewport */}
        <div
          className={`relative h-[520px] w-full overflow-hidden ${hideMode ? "cursor-crosshair" : ""}`}
        >
          <div ref={mountRef} className="h-full w-full" />

          {hideMode && (
            <div
              data-testid="studio-3d-hide-banner"
              className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full border border-red-500/40 bg-red-950/90 px-3.5 py-1 text-[11px] font-medium text-red-200 shadow"
            >
              Hide mode — click parts to hide (Esc to exit)
            </div>
          )}

          {isPartial && (
            <div className="absolute top-3 left-3 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[11px] font-medium text-amber-300">
              Direct assembly active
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
                <li><kbd className="font-mono text-foreground">L</kbd> Cycle label modes</li>
                <li><kbd className="font-mono text-foreground">M</kbd> Toggle measure tool</li>
                <li><kbd className="font-mono text-foreground">H / Esc</kbd> Hide mode on / off</li>
                <li><kbd className="font-mono text-foreground">Ctrl+Z / Shift+Z</kbd> Undo / Redo hide (when focused)</li>
              </ul>
            </div>
          )}

          {/* SVG leader lines from decluttered labels to exact part anchors */}
          {placedLabels.length > 0 && (
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              {placedLabels.map((l) => (
                <line
                  key={`ln-${l.partId}`}
                  x1={l.anchorX}
                  y1={l.anchorY}
                  x2={l.x}
                  y2={l.y}
                  stroke={theme === "dark" ? "rgba(232,176,74,0.55)" : "rgba(37,99,235,0.55)"}
                  strokeWidth={1}
                  strokeDasharray="3 2"
                />
              ))}
            </svg>
          )}

          {/* Decluttered, non-overlapping screen-space labels */}
          {placedLabels.map((l) => (
            <button
              key={l.partId}
              type="button"
              title={l.fullText}
              data-testid={`studio-3d-label-${l.partId}`}
              onClick={() => {
                if (hideMode) onToggleHidePart?.(l.partId);
                else onSelectPart?.(l.partId);
              }}
              style={{
                left: `${l.x}px`,
                top: `${l.y}px`,
                transform: "translate(-50%, -50%)",
              }}
              className={`absolute rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap shadow-sm backdrop-blur transition-colors ${
                selectedPartId === l.partId
                  ? "border-primary bg-primary text-primary-fg"
                  : "border-border bg-surface/90 text-foreground hover:border-primary"
              }`}
            >
              {l.text}
            </button>
          ))}

          {/* Selected Part Properties Card */}
          {selectedPart && (
            <div
              data-testid="studio-3d-part-card"
              className="absolute right-3 top-3 w-60 rounded-2xl border border-border bg-surface/95 p-3.5 text-xs shadow-lg backdrop-blur"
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

          {selectedWire && (
            <div
              data-testid="studio-3d-wire-card"
              className="absolute bottom-10 left-3 rounded-xl border border-primary/40 bg-surface/95 px-3 py-2 text-xs shadow backdrop-blur"
            >
              <span
                className="mr-2 inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: selectedWire.signalType === "ground" ? "#94a3b8" : selectedWire.colorHex }}
              />
              <strong className="font-mono">{selectedWire.label}</strong>
              <span className="ml-2 text-muted capitalize">{selectedWire.signalType} · {selectedWire.voltageV} V</span>
            </div>
          )}

          <div className="pointer-events-none absolute bottom-2 left-3 rounded-full border border-border bg-surface/90 px-2.5 py-1 text-[10px] text-muted">
            {CONCEPT_MODEL_LABEL}
          </div>
        </div>

        {/* Sliders footer: Explode + Group + Leader lines + Section + Speed + Reset */}
        <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-2.5 text-xs">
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

          <select
            aria-label="Explode group"
            data-testid="studio-3d-explode-group"
            data-feature-id="studio.3d.explode-group"
            value={explodeGroup}
            onChange={(e) => setExplodeGroup(e.target.value as AssemblyGroup | "all")}
            className="rounded-full border border-border bg-background px-2 py-0.5 text-[11px]"
          >
            <option value="all">All groups</option>
            {availableGroups.map((g) => (
              <option key={g} value={g}>
                {ASSEMBLY_GROUP_LABELS[g]}
              </option>
            ))}
          </select>

          <button
            type="button"
            data-testid="studio-3d-toggle-leaders"
            data-feature-id="studio.3d.leader-lines"
            onClick={() => setShowLeaderLines((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${
              showLeaderLines ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted"
            }`}
          >
            <GitCommitHorizontal className="h-3 w-3" /> Lines
          </button>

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
            onClick={() => applyQuickView("reset")}
            className="ml-auto inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] hover:bg-muted/10"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
        </div>
      </div>

      <WiringPanel
        spec={spec}
        netlist={netlist}
        selectedWireId={selectedWireId}
        onSelectWire={(w: NetlistWire | null) => setSelectedWireId(w?.id ?? null)}
      />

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
