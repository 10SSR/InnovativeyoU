"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Box, Download, Layers, Undo2, Redo2, Upload, Cpu, ExternalLink } from "lucide-react";
import {
  checkAabbCollision,
  computeMeshMetrics,
  createEnclosureGeometry,
  createSketchExtrudeGeometry,
  exportGeometryTo3mfBlob,
  exportGeometryToAsciiStl,
  parse3mfToGeometry,
  parseAsciiStl,
  parseObjToGeometry,
  REFERENCE_BOARDS,
} from "@/lib/workspace/studio3d/cad-kernel";
import {
  checkPrintability,
  PRINTER_BEDS,
  sliceGeometryToGcode,
  type SliceResult,
} from "@/lib/workspace/studio3d/slicer";

interface ModelParams {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  filletMm: number;
  wallMm: number;
  mode: "solid" | "enclosure";
}

export interface Studio3DPanelSnapshot {
  params: ModelParams;
  selectedBoardId: string;
  bedId: string;
  layerHeight: number;
  infillPct: number;
}

export function Studio3DPanel({
  projectName,
  externalSnapshot,
  onSnapshotChange,
}: {
  projectName: string;
  externalSnapshot?: Studio3DPanelSnapshot | null;
  onSnapshotChange?: (snap: Studio3DPanelSnapshot) => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const boardMeshRef = useRef<THREE.Mesh | null>(null);

  const [params, setParams] = useState<ModelParams>(
    externalSnapshot?.params ?? {
      widthMm: 60,
      depthMm: 45,
      heightMm: 22,
      filletMm: 3,
      wallMm: 2.4,
      mode: "solid",
    }
  );
  const [past, setPast] = useState<ModelParams[]>([]);
  const [future, setFuture] = useState<ModelParams[]>([]);
  const [importedGeo, setImportedGeo] = useState<THREE.BufferGeometry | null>(null);
  const [selectedBoardId, setSelectedBoardId] = useState<string>(
    externalSnapshot?.selectedBoardId ?? "uno"
  );
  const [showBoardRef, setShowBoardRef] = useState(true);

  const [bedId, setBedId] = useState(externalSnapshot?.bedId ?? PRINTER_BEDS[0]!.id);
  const [layerHeight, setLayerHeight] = useState(externalSnapshot?.layerHeight ?? 0.2);
  const [infillPct, setInfillPct] = useState(externalSnapshot?.infillPct ?? 20);
  const [sliceResult, setSliceResult] = useState<SliceResult | null>(null);

  useEffect(() => {
    onSnapshotChange?.({
      params,
      selectedBoardId,
      bedId,
      layerHeight,
      infillPct,
    });
  }, [params, selectedBoardId, bedId, layerHeight, infillPct, onSnapshotChange]);

  const activeGeometry = useMemo(() => {
    if (importedGeo) return importedGeo;
    if (params.mode === "enclosure") {
      return createEnclosureGeometry({
        innerLengthMm: params.widthMm,
        innerWidthMm: params.depthMm,
        innerHeightMm: params.heightMm,
        wallMm: params.wallMm,
        filletMm: params.filletMm,
      });
    }
    return createSketchExtrudeGeometry({
      widthMm: params.widthMm,
      depthMm: params.depthMm,
      heightMm: params.heightMm,
      filletMm: params.filletMm,
    });
  }, [importedGeo, params]);

  const metrics = useMemo(() => computeMeshMetrics(activeGeometry), [activeGeometry]);
  const selectedBed = PRINTER_BEDS.find((b) => b.id === bedId) ?? PRINTER_BEDS[0]!;
  const printability = useMemo(
    () => checkPrintability(metrics, selectedBed, params.wallMm),
    [metrics, selectedBed, params.wallMm]
  );

  const refBoard = REFERENCE_BOARDS.find((b) => b.id === selectedBoardId) ?? REFERENCE_BOARDS[0]!;
  const boardCollision = useMemo(() => {
    if (!showBoardRef) return false;
    const boardBox = {
      min: [-refBoard.lengthMm / 2, -refBoard.widthMm / 2, 2] as [number, number, number],
      max: [refBoard.lengthMm / 2, refBoard.widthMm / 2, 2 + refBoard.heightMm] as [number, number, number],
    };
    return params.mode === "solid" && checkAabbCollision(metrics, boardBox);
  }, [metrics, params.mode, refBoard, showBoardRef]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#07090c");

    const camera = new THREE.PerspectiveCamera(45, el.clientWidth / 380, 0.1, 2000);
    camera.position.set(110, -110, 95);
    camera.up.set(0, 0, 1);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(el.clientWidth, 380);
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    const grid = new THREE.GridHelper(220, 22, 0xe8b04a, 0x262b33);
    grid.rotation.x = Math.PI / 2;
    scene.add(grid);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.4);
    dirLight.position.set(120, -80, 180);
    scene.add(dirLight);
    scene.add(new THREE.AmbientLight(0xffffff, 0.55));

    const mat = new THREE.MeshStandardMaterial({
      color: 0xe8b04a,
      roughness: 0.45,
      metalness: 0.15,
      transparent: true,
      opacity: 0.85,
    });
    const mesh = new THREE.Mesh(activeGeometry, mat);
    meshRef.current = mesh;
    scene.add(mesh);

    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      wireframe: true,
    });
    const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), boardMat);
    boardMeshRef.current = boardMesh;
    scene.add(boardMesh);

    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      controls.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.geometry = activeGeometry;
    }
    if (boardMeshRef.current) {
      boardMeshRef.current.visible = showBoardRef;
      boardMeshRef.current.geometry.dispose();
      boardMeshRef.current.geometry = new THREE.BoxGeometry(
        refBoard.lengthMm,
        refBoard.widthMm,
        refBoard.heightMm
      );
      boardMeshRef.current.position.set(0, 0, 2 + refBoard.heightMm / 2);
    }
  }, [activeGeometry, refBoard, showBoardRef]);

  const updateParams = (patch: Partial<ModelParams>) => {
    setImportedGeo(null);
    setSliceResult(null);
    setPast((p) => [...p.slice(-19), params]);
    setFuture([]);
    setParams((prev) => ({ ...prev, ...patch }));
  };

  const handleImport = async (file: File) => {
    const name = file.name.toLowerCase();
    if (name.endsWith(".3mf")) {
      const geo = await parse3mfToGeometry(await file.arrayBuffer());
      setImportedGeo(geo);
    } else if (name.endsWith(".obj")) {
      setImportedGeo(parseObjToGeometry(await file.text()));
    } else {
      setImportedGeo(parseAsciiStl(await file.text()));
    }
    setSliceResult(null);
  };

  const downloadStl = () => {
    const stl = exportGeometryToAsciiStl(activeGeometry, projectName);
    const blob = new Blob([stl], { type: "model/stl" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectName.toLowerCase().replace(/\s+/g, "-")}.stl`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const download3mf = async () => {
    const blob = await exportGeometryTo3mfBlob(activeGeometry, projectName);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectName.toLowerCase().replace(/\s+/g, "-")}.3mf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadGcode = () => {
    if (!sliceResult) return;
    const blob = new Blob([sliceResult.gcode], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectName.toLowerCase().replace(/\s+/g, "-")}.gcode`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="ws-panel p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span>
          <strong>New:</strong> Try the <strong>3D Concept Studio</strong> to describe a project, review a CAD-style multi-view drawing, and generate an interactive 3D concept.
        </span>
        <Link
          href="/workspace/studio"
          data-testid="workspace-open-concept-studio"
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ws-gold)] bg-[var(--ws-gold-soft)] px-3 py-1 font-medium text-[var(--ws-gold)] hover:opacity-90"
        >
          Open Concept Studio <ExternalLink className="h-3 w-3" />
        </Link>
      </div>
      <section className="ws-panel p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="ws-display font-bold text-[var(--ws-gold)] flex items-center gap-1.5">
            <Box className="h-4 w-4" />
            3D Studio &amp; Print Prep
          </span>
          <button
            type="button"
            disabled={past.length === 0}
            onClick={() => {
              const prev = past[past.length - 1];
              if (!prev) return;
              setPast((p) => p.slice(0, -1));
              setFuture((f) => [params, ...f]);
              setParams(prev);
            }}
            aria-label="Undo 3D edit"
            className="ws-btn ws-btn--ghost px-2 py-1"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={future.length === 0}
            onClick={() => {
              const next = future[0];
              if (!next) return;
              setFuture((f) => f.slice(1));
              setPast((p) => [...p, params]);
              setParams(next);
            }}
            aria-label="Redo 3D edit"
            className="ws-btn ws-btn--ghost px-2 py-1"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <label className="ws-btn ws-btn--ghost text-[11px] cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            Import STL/3MF/OBJ
            <input
              type="file"
              accept=".stl,.3mf,.obj"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImport(f);
              }}
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={downloadStl} data-testid="ws-3d-export-stl" className="ws-btn ws-btn--ghost text-xs">
            <Download className="h-3.5 w-3.5" />
            STL
          </button>
          <button type="button" onClick={download3mf} data-testid="ws-3d-export-3mf" className="ws-btn ws-btn--ghost text-xs">
            <Download className="h-3.5 w-3.5" />
            3MF
          </button>
          <Link href="/custom/new" className="ws-btn text-xs">
            <ExternalLink className="h-3.5 w-3.5" />
            Order Custom Print
          </Link>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="lg:col-span-4 ws-panel p-4 space-y-3 text-xs">
          <h4 className="ws-display font-bold text-[var(--ws-gold)]">Parametric Feature Tree</h4>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => updateParams({ mode: "solid" })}
              className={`ws-btn text-xs flex-1 ${params.mode === "solid" ? "" : "ws-btn--ghost"}`}
            >
              Sketch &amp; Extrude
            </button>
            <button
              type="button"
              onClick={() => updateParams({ mode: "enclosure" })}
              className={`ws-btn text-xs flex-1 ${params.mode === "enclosure" ? "" : "ws-btn--ghost"}`}
            >
              Enclosure
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="text-[10px] text-[var(--ws-muted)] block">Width (mm)</span>
              <input type="number" min={5} value={params.widthMm} onChange={(e) => updateParams({ widthMm: Number(e.target.value) })} className="ws-input text-xs py-1" />
            </label>
            <label>
              <span className="text-[10px] text-[var(--ws-muted)] block">Depth (mm)</span>
              <input type="number" min={5} value={params.depthMm} onChange={(e) => updateParams({ depthMm: Number(e.target.value) })} className="ws-input text-xs py-1" />
            </label>
            <label>
              <span className="text-[10px] text-[var(--ws-muted)] block">Height (mm)</span>
              <input type="number" min={2} value={params.heightMm} onChange={(e) => updateParams({ heightMm: Number(e.target.value) })} className="ws-input text-xs py-1" />
            </label>
            <label>
              <span className="text-[10px] text-[var(--ws-muted)] block">Fillet (mm)</span>
              <input type="number" min={0} step={0.5} value={params.filletMm} onChange={(e) => updateParams({ filletMm: Number(e.target.value) })} className="ws-input text-xs py-1" />
            </label>
          </div>

          <div className="border-t border-white/10 pt-3 space-y-2">
            <h4 className="ws-display font-bold text-[var(--ws-gold)] flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" />
              Electronics Reference Body
            </h4>
            <div className="flex gap-2 items-center">
              <select
                value={selectedBoardId}
                onChange={(e) => setSelectedBoardId(e.target.value)}
                className="ws-input text-xs flex-1"
              >
                {REFERENCE_BOARDS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.lengthMm}×{b.widthMm} mm)
                  </option>
                ))}
              </select>
              <input
                type="checkbox"
                checked={showBoardRef}
                onChange={(e) => setShowBoardRef(e.target.checked)}
                aria-label="Show reference board"
              />
            </div>
            {boardCollision && (
              <p className="text-[var(--ws-warn)]">
                Collision detected with {refBoard.name}. Switch to Enclosure mode or resize.
              </p>
            )}
          </div>

          <div className="ws-mono border-t border-white/10 pt-3 text-[11px] space-y-1">
            <p>
              Bounds: {metrics.sizeX} × {metrics.sizeY} × {metrics.sizeZ} mm
            </p>
            <p>Volume: {metrics.volumeMm3} mm³</p>
          </div>
        </section>

        <section className="lg:col-span-8 ws-panel p-2">
          <div ref={mountRef} data-testid="ws-3d-viewport" className="w-full h-[380px]" />
        </section>
      </div>

      <section className="ws-panel p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="ws-display font-bold text-[var(--ws-gold)] flex items-center gap-1.5">
            <Layers className="h-4 w-4" />
            Print Preparation &amp; G-code Slicer
          </h4>
          <button
            type="button"
            data-testid="ws-3d-slice"
            onClick={() =>
              setSliceResult(
                sliceGeometryToGcode(activeGeometry, {
                  layerHeightMm: layerHeight,
                  infillPct,
                  bed: selectedBed,
                })
              )
            }
            className="ws-btn text-xs"
          >
            Slice Model
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label>
            <span className="text-[10px] text-[var(--ws-muted)] block">Printer Bed</span>
            <select value={bedId} onChange={(e) => setBedId(e.target.value)} className="ws-input text-xs">
              {PRINTER_BEDS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="text-[10px] text-[var(--ws-muted)] block">Layer Height (mm)</span>
            <input type="number" step="0.04" min={0.08} max={0.32} value={layerHeight} onChange={(e) => setLayerHeight(Number(e.target.value))} className="ws-input text-xs" />
          </label>
          <label>
            <span className="text-[10px] text-[var(--ws-muted)] block">Infill (%)</span>
            <input type="number" min={0} max={100} step={5} value={infillPct} onChange={(e) => setInfillPct(Number(e.target.value))} className="ws-input text-xs" />
          </label>
        </div>

        {printability.warnings.map((w, idx) => (
          <p key={idx} className="text-[var(--ws-warn)]">{w}</p>
        ))}

        {sliceResult && (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--ws-line)] bg-black/30 p-3">
            <div className="ws-mono space-x-4">
              <span>Layers: {sliceResult.layerCount}</span>
              <span>Est. Time: {sliceResult.estimatedMinutes} min</span>
              <span>Filament: {sliceResult.filamentGrams} g</span>
              <span>Est. Material Cost: ₹{sliceResult.estimatedCostInr}</span>
            </div>
            <button type="button" onClick={downloadGcode} data-testid="ws-3d-export-gcode" className="ws-btn text-xs">
              <Download className="h-3.5 w-3.5" />
              Download .gcode
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
