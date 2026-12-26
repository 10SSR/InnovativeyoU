"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Camera, FlipVertical2, RotateCcw } from "lucide-react";
import { padWorldPos } from "@/lib/pcb/gerber-writer";
import { MASK_COLORS, type PcbBoard } from "@/lib/pcb/types";

interface Pcb3DViewProps {
  board: PcbBoard;
}

export function Pcb3DView({ board }: Pcb3DViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const stateRef = useRef({ theta: 0.55, phi: 0.95, radius: 58, target: new THREE.Vector3(15, 0, 10) });
  const [showComponents, setShowComponents] = useState(true);
  const [showCopper, setShowCopper] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  const updateCamera = () => {
    const cam = cameraRef.current;
    if (!cam) return;
    const { theta, phi, radius, target } = stateRef.current;
    cam.position.set(
      target.x + radius * Math.sin(phi) * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * Math.sin(phi) * Math.cos(theta)
    );
    cam.lookAt(target);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      const t = window.setTimeout(() => {
        setWebglError("WebGL is unavailable in this browser environment.");
      }, 0);
      return () => window.clearTimeout(t);
    }

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x0b0e14);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 1000);
    cameraRef.current = camera;

    // Lights
    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const dir = new THREE.DirectionalLight(0xffffff, 0.9);
    dir.position.set(30, 50, 35);
    scene.add(dir);
    const dir2 = new THREE.DirectionalLight(0x93c5fd, 0.35);
    dir2.position.set(-30, -30, -25);
    scene.add(dir2);

    // Compute board bounding box
    const xs = board.outline.flatMap((o) => [o.x1, o.x2]);
    const ys = board.outline.flatMap((o) => [o.y1, o.y2]);
    const minX = xs.length ? Math.min(...xs) : 0;
    const minY = ys.length ? Math.min(...ys) : 0;
    const maxX = xs.length ? Math.max(...xs) : 30;
    const maxY = ys.length ? Math.max(...ys) : 20;
    const bw = Math.max(10, maxX - minX);
    const bh = Math.max(10, maxY - minY);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const thk = board.setup.thicknessMm || 1.6;
    stateRef.current.target.set(cx, 0, cy);
    stateRef.current.radius = Math.max(bw, bh) * 1.65;
    updateCamera();

    // Substrate
    const maskHex = MASK_COLORS[board.setup.maskColor].hex;
    const boardGeo = new THREE.BoxGeometry(bw, thk, bh);
    const boardMat = new THREE.MeshStandardMaterial({ color: maskHex, roughness: 0.45, metalness: 0.1 });
    const boardMesh = new THREE.Mesh(boardGeo, boardMat);
    boardMesh.position.set(cx, 0, cy);
    scene.add(boardMesh);

    // Copper tracks & pads
    if (showCopper) {
      const fMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.35, metalness: 0.6 });
      const bMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.6 });
      const padMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.25, metalness: 0.85 });

      for (const t of board.tracks) {
        const len = Math.hypot(t.x2 - t.x1, t.y2 - t.y1);
        if (len <= 0.01) continue;
        const g = new THREE.BoxGeometry(len, 0.06, t.width);
        const m = new THREE.Mesh(g, t.layer === "B.Cu" ? bMat : fMat);
        m.position.set((t.x1 + t.x2) / 2, t.layer === "B.Cu" ? -thk / 2 - 0.03 : thk / 2 + 0.03, (t.y1 + t.y2) / 2);
        m.rotation.y = -Math.atan2(t.y2 - t.y1, t.x2 - t.x1);
        scene.add(m);
      }

      for (const fp of board.footprints) {
        for (const pad of fp.pads) {
          if (pad.type === "np_thru_hole") continue;
          const pos = padWorldPos(fp, pad);
          const g = new THREE.BoxGeometry(pad.w, pad.type === "thru_hole" ? thk + 0.12 : 0.07, pad.h);
          const m = new THREE.Mesh(g, padMat);
          m.position.set(pos.x, pad.type === "thru_hole" ? 0 : fp.side === "B" ? -thk / 2 - 0.035 : thk / 2 + 0.035, pos.y);
          scene.add(m);
        }
      }

      for (const v of board.vias) {
        const g = new THREE.CylinderGeometry(v.size / 2, v.size / 2, thk + 0.1, 16);
        const m = new THREE.Mesh(g, padMat);
        m.position.set(v.x, 0, v.y);
        scene.add(m);
      }
    }

    // Component bodies
    if (showComponents) {
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6, metalness: 0.15 });
      for (const fp of board.footprints) {
        if (!fp.bodyBox || fp.bodyHeightMm <= 0.2) continue;
        const h = fp.bodyHeightMm;
        const g =
          fp.bodyBox.shape === "cylinder"
            ? new THREE.CylinderGeometry(fp.bodyBox.w / 2, fp.bodyBox.w / 2, h, 20)
            : new THREE.BoxGeometry(fp.bodyBox.w, h, fp.bodyBox.h);
        const m = new THREE.Mesh(g, bodyMat);
        const sideSign = fp.side === "B" ? -1 : 1;
        m.position.set(fp.x, sideSign * (thk / 2 + h / 2), fp.y);
        m.rotation.y = -(fp.rotation * Math.PI) / 180;
        scene.add(m);
      }
    }

    let raf = 0;
    const renderLoop = () => {
      raf = requestAnimationFrame(renderLoop);
      renderer.render(scene, camera);
    };
    renderLoop();

    return () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
    };
  }, [board, showComponents, showCopper]);

  const dragRef = useRef<{ x: number; y: number; theta: number; phi: number } | null>(null);

  const exportPng = () => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const url = renderer.domElement.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = "pcb-3d-view.png";
    a.click();
  };

  return (
    <div className="space-y-2" data-testid="pcb-3d-workspace">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              stateRef.current.phi = 0.08;
              stateRef.current.theta = 0;
              updateCamera();
            }}
            data-testid="pcb-3d-top"
            className="rounded-full border border-border px-2.5 py-1 hover:bg-surface-2"
          >
            Top
          </button>
          <button
            type="button"
            onClick={() => {
              stateRef.current.phi = Math.PI - 0.08;
              stateRef.current.theta = 0;
              updateCamera();
            }}
            data-testid="pcb-3d-bottom"
            className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-surface-2"
          >
            <FlipVertical2 className="h-3 w-3" /> Bottom
          </button>
          <button
            type="button"
            onClick={() => {
              stateRef.current.phi = 0.95;
              stateRef.current.theta = 0.55;
              updateCamera();
            }}
            className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-surface-2"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
          <label className="inline-flex items-center gap-1.5 text-[11px]">
            <input type="checkbox" checked={showCopper} onChange={(e) => setShowCopper(e.target.checked)} />
            Copper
          </label>
          <label className="inline-flex items-center gap-1.5 text-[11px]">
            <input type="checkbox" checked={showComponents} onChange={(e) => setShowComponents(e.target.checked)} />
            Components
          </label>
        </div>
        <button
          type="button"
          onClick={exportPng}
          data-testid="pcb-3d-export-png"
          className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 font-medium text-primary-fg hover:opacity-90"
        >
          <Camera className="h-3.5 w-3.5" /> PNG Screenshot
        </button>
      </div>

      {webglError ? (
        <div className="rounded-2xl border border-border bg-surface p-8 text-center text-xs text-muted">{webglError}</div>
      ) : (
        <div
          ref={containerRef}
          className="h-[520px] w-full cursor-grab overflow-hidden rounded-2xl border border-border bg-[#0b0e14] active:cursor-grabbing"
          data-testid="pcb-3d-canvas-wrap"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = { x: e.clientX, y: e.clientY, theta: stateRef.current.theta, phi: stateRef.current.phi };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current) return;
            stateRef.current.theta = dragRef.current.theta - (e.clientX - dragRef.current.x) * 0.008;
            stateRef.current.phi = Math.max(0.08, Math.min(Math.PI - 0.08, dragRef.current.phi - (e.clientY - dragRef.current.y) * 0.008));
            updateCamera();
          }}
          onPointerUp={() => {
            dragRef.current = null;
          }}
          onWheel={(e) => {
            e.preventDefault();
            stateRef.current.radius = Math.max(12, Math.min(240, stateRef.current.radius * (e.deltaY > 0 ? 1.1 : 0.9)));
            updateCamera();
          }}
        />
      )}
    </div>
  );
}
