"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Camera, FlipVertical2, Moon, RotateCcw, Sun } from "lucide-react";
import { padWorldPos } from "@/lib/pcb/gerber-writer";
import { MASK_COLORS, type PcbBoard, type PcbFootprint } from "@/lib/pcb/types";
import {
  configureStudioRenderer,
  createStudioEnvironment,
  createStudioLightingRig,
  getFr4MaskWeaveSet,
  getStudioBackdropTexture,
  getStudioFloorTexture,
  type StudioBackdropMode,
} from "@/lib/studio/studio-render-utils";

interface Pcb3DViewProps {
  board: PcbBoard;
}

/**
 * Renders the board's real silkscreen outlines, component references, and edge border
 * onto a transparent overlay CanvasTexture so the 3D PCB looks like a manufactured board.
 */
function buildBoardSilkOverlay(
  board: PcbBoard,
  minX: number,
  minY: number,
  bw: number,
  bh: number,
  silkColor: string
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const pxPerMm = Math.min(20, Math.max(8, Math.round(1024 / Math.max(bw, bh, 1))));
  const cw = Math.max(256, Math.round(bw * pxPerMm));
  const ch = Math.max(256, Math.round(bh * pxPerMm));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, cw, ch);
  ctx.strokeStyle = silkColor;
  ctx.fillStyle = silkColor;
  ctx.lineWidth = Math.max(1.2, pxPerMm * 0.14);

  const tx = (x: number) => (x - minX) * pxPerMm;
  const ty = (y: number) => (y - minY) * pxPerMm;

  // Perimeter silkscreen margin
  ctx.strokeRect(pxPerMm * 0.6, pxPerMm * 0.6, cw - pxPerMm * 1.2, ch - pxPerMm * 1.2);

  for (const fp of board.footprints) {
    if (fp.side === "B") continue;
    ctx.save();
    ctx.translate(tx(fp.x), ty(fp.y));
    ctx.rotate((fp.rotation * Math.PI) / 180);
    for (const ln of fp.silkLines) {
      ctx.beginPath();
      ctx.moveTo(ln.x1 * pxPerMm, ln.y1 * pxPerMm);
      ctx.lineTo(ln.x2 * pxPerMm, ln.y2 * pxPerMm);
      ctx.stroke();
    }
    for (const c of fp.silkCircles ?? []) {
      ctx.beginPath();
      ctx.arc(c.cx * pxPerMm, c.cy * pxPerMm, c.r * pxPerMm, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    if (fp.ref) {
      ctx.font = `600 ${Math.max(10, Math.round(pxPerMm * 1.15))}px ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(fp.ref, tx(fp.x), ty(fp.courtyard.minY + fp.y) - 2);
    }
  }

  for (const txt of board.texts ?? []) {
    if (txt.layer !== "F.SilkS") continue;
    ctx.save();
    ctx.translate(tx(txt.x), ty(txt.y));
    ctx.rotate(((txt.rotation ?? 0) * Math.PI) / 180);
    ctx.font = `600 ${Math.max(10, Math.round(txt.size * pxPerMm))}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(txt.text, 0, 0);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function addDetailedComponent(
  parent: THREE.Group,
  fp: PcbFootprint,
  thk: number,
  mats: {
    icBody: THREE.MeshPhysicalMaterial;
    smdRes: THREE.MeshPhysicalMaterial;
    smdCap: THREE.MeshPhysicalMaterial;
    headerPlastic: THREE.MeshPhysicalMaterial;
    silverMetal: THREE.MeshPhysicalMaterial;
    goldMetal: THREE.MeshPhysicalMaterial;
    ledRed: THREE.MeshPhysicalMaterial;
    ledGreen: THREE.MeshPhysicalMaterial;
    tactMetal: THREE.MeshPhysicalMaterial;
    silkDot: THREE.MeshBasicMaterial;
  }
) {
  const ref = fp.ref.toUpperCase();
  const key = fp.footprintKey.toLowerCase();

  // Derive realistic body dimensions for imported KiCad footprints that omit bodyBox/bodyHeightMm
  let w = fp.bodyBox?.w ?? 0;
  let d = fp.bodyBox?.h ?? 0;
  let h = fp.bodyHeightMm ?? 0;
  let shape: "box" | "cylinder" = fp.bodyBox?.shape ?? "box";

  if ((w <= 0.1 || d <= 0.1 || h <= 0.2) && fp.pads.length > 0) {
    const pxs = fp.pads.map((p) => p.x);
    const pys = fp.pads.map((p) => p.y);
    const pw = Math.max(...pxs) - Math.min(...pxs) + Math.max(...fp.pads.map((p) => p.w));
    const pd = Math.max(...pys) - Math.min(...pys) + Math.max(...fp.pads.map((p) => p.h));
    if (ref.startsWith("J") || ref.startsWith("P") || key.includes("header") || key.includes("pin")) {
      w = Math.max(2.5, pw + 0.6);
      d = Math.max(2.5, pd + 0.6);
      h = 8.5;
    } else if (ref.startsWith("R") || ref.startsWith("C")) {
      w = Math.max(2.0, pw * 0.92);
      d = Math.max(1.25, pd * 0.95);
      h = Math.max(0.6, Math.min(1.4, d * 0.55));
    } else if (ref.startsWith("LED") || ref.startsWith("D")) {
      w = Math.max(2.0, pw * 0.9);
      d = Math.max(1.4, pd * 0.95);
      h = Math.max(1.1, d * 0.75);
      if (fp.pads.every((p) => p.type === "thru_hole")) {
        shape = "cylinder";
        w = 3.0;
        d = 3.0;
        h = 4.6;
      }
    } else if (ref.startsWith("U")) {
      w = Math.max(4, pw * 0.85);
      d = Math.max(4, pd * 0.85);
      h = 1.8;
    }
  }

  if (w <= 0.1 || d <= 0.1 || h <= 0.2) return;

  const sideSign = fp.side === "B" ? -1 : 1;

  const group = new THREE.Group();
  group.position.set(fp.x, sideSign * (thk / 2), fp.y);
  group.rotation.y = -(fp.rotation * Math.PI) / 180;
  if (sideSign < 0) group.scale.y = -1;

  if (ref.startsWith("LED") || ref.startsWith("D") || key.includes("led")) {
    const isGreen = fp.value.toLowerCase().includes("grn") || fp.value.toLowerCase().includes("green");
    const lensMat = isGreen ? mats.ledGreen : mats.ledRed;
    if (shape === "cylinder") {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.54, w * 0.54, h * 0.2, 20), lensMat);
      base.position.y = h * 0.1;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.45, w * 0.45, h * 0.55, 20), lensMat);
      body.position.y = h * 0.45;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(w * 0.45, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), lensMat);
      dome.position.y = h * 0.72;
      group.add(base, body, dome);
    } else {
      const sub = new THREE.Mesh(new RoundedBoxGeometry(w, h * 0.42, d, 2, Math.min(0.08, h * 0.1)), mats.smdCap);
      sub.position.y = h * 0.21;
      const lens = new THREE.Mesh(new RoundedBoxGeometry(w * 0.62, h * 0.62, d * 0.85, 2, Math.min(0.12, h * 0.15)), lensMat);
      lens.position.y = h * 0.65;
      group.add(sub, lens);
      for (const sx of [-1, 1]) {
        const cap = new THREE.Mesh(new RoundedBoxGeometry(w * 0.18, h * 0.48, d * 1.02, 1, 0.04), mats.silverMetal);
        cap.position.set(sx * (w * 0.43), h * 0.24, 0);
        group.add(cap);
      }
    }
  } else if (ref.startsWith("R") || key.includes("0805") || key.includes("0603") || key.includes("1206")) {
    const isCap = ref.startsWith("C");
    const core = new THREE.Mesh(
      new RoundedBoxGeometry(w * 0.68, h, d * 0.96, 2, Math.min(0.06, h * 0.15)),
      isCap ? mats.smdCap : mats.smdRes
    );
    core.position.y = h / 2;
    group.add(core);
    for (const sx of [-1, 1]) {
      const end = new THREE.Mesh(
        new RoundedBoxGeometry(w * 0.2, h * 1.02, d, 1, Math.min(0.05, h * 0.12)),
        mats.silverMetal
      );
      end.position.set(sx * (w * 0.41), h / 2, 0);
      group.add(end);
    }
  } else if (ref.startsWith("J") || ref.startsWith("P") || key.includes("header") || key.includes("usb")) {
    if (key.includes("usb")) {
      const shield = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(0.6, h * 0.18)), mats.silverMetal);
      shield.position.y = h / 2;
      group.add(shield);
      const tongue = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, h * 0.28, d * 0.6), mats.headerPlastic);
      tongue.position.set(0, h * 0.5, d * 0.16);
      group.add(tongue);
    } else {
      const shroud = new THREE.Mesh(new THREE.BoxGeometry(w, Math.min(2.5, h * 0.42), d), mats.headerPlastic);
      shroud.position.y = Math.min(1.25, h * 0.21);
      group.add(shroud);
      for (const pad of fp.pads) {
        if (pad.type !== "thru_hole") continue;
        const pin = new THREE.Mesh(new THREE.BoxGeometry(0.64, h, 0.64), mats.goldMetal);
        pin.position.set(pad.x, h / 2, pad.y);
        group.add(pin);
      }
    }
  } else if (ref.startsWith("SW") || key.includes("switch") || key.includes("button")) {
    const base = new THREE.Mesh(new RoundedBoxGeometry(w, h * 0.62, d, 2, 0.15), mats.headerPlastic);
    base.position.y = h * 0.31;
    const plate = new THREE.Mesh(new RoundedBoxGeometry(w * 0.94, h * 0.16, d * 0.94, 1, 0.08), mats.tactMetal);
    plate.position.y = h * 0.68;
    const plunger = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.28, Math.min(w, d) * 0.28, h * 0.35, 20), mats.headerPlastic);
    plunger.position.y = h * 0.88;
    group.add(base, plate, plunger);
  } else if (shape === "cylinder") {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, h, 24), mats.silverMetal);
    body.position.y = h / 2;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.46, w * 0.46, 0.08, 24), mats.icBody);
    cap.position.y = h + 0.02;
    group.add(body, cap);
  } else {
    // IC package / module / generic molded housing
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(w, h, d, 2, Math.min(0.28, Math.min(w, h, d) * 0.14)),
      mats.icBody
    );
    body.position.y = h / 2;
    group.add(body);

    // Pin-1 orientation marker dot
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(0.45, Math.min(w, d) * 0.08), Math.min(0.45, Math.min(w, d) * 0.08), 0.05, 16), mats.silkDot);
    dot.position.set(-w * 0.34, h + 0.015, -d * 0.34);
    group.add(dot);

    // Metallic IC leads along pads
    for (const pad of fp.pads) {
      if (pad.type !== "smd") continue;
      const lead = new THREE.Mesh(new THREE.BoxGeometry(pad.w * 0.52, Math.min(0.32, h * 0.32), pad.h * 0.52), mats.silverMetal);
      lead.position.set(pad.x, Math.min(0.16, h * 0.16), pad.y);
      group.add(lead);
    }
  }

  group.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  parent.add(group);
}

export function Pcb3DView({ board }: Pcb3DViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const defaultCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 }>({
    pos: new THREE.Vector3(30, 35, 35),
    target: new THREE.Vector3(15, 0, 10),
  });
  const [showComponents, setShowComponents] = useState(true);
  const [showCopper, setShowCopper] = useState(true);
  const [studioMode, setStudioMode] = useState<StudioBackdropMode>("light");
  const [webglError, setWebglError] = useState<string | null>(null);

  const setView = (view: "top" | "bottom" | "iso") => {
    const cam = cameraRef.current;
    const controls = controlsRef.current;
    if (!cam || !controls) return;
    const { pos, target } = defaultCamRef.current;
    const dist = pos.distanceTo(target);
    if (view === "top") {
      cam.position.set(target.x, target.y + dist * 0.96, target.z + 0.05);
    } else if (view === "bottom") {
      cam.position.set(target.x, target.y - dist * 0.96, target.z + 0.05);
    } else {
      cam.position.copy(pos);
    }
    controls.target.copy(target);
    controls.update();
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
    const height = container.clientHeight || 540;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    configureStudioRenderer(renderer, studioMode);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background =
      getStudioBackdropTexture(studioMode) ??
      new THREE.Color(studioMode === "light" ? "#eef2f6" : "#141820");

    const envHandle = createStudioEnvironment(renderer);
    if (envHandle) {
      scene.environment = envHandle.envMap;
      scene.environmentIntensity = studioMode === "light" ? 0.92 : 1.05;
    }

    // Board bounds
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
    const span = Math.max(bw, bh);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, Math.max(1500, span * 16));
    const target = new THREE.Vector3(cx, 0, cy);
    const initPos = new THREE.Vector3(cx + span * 0.65, span * 0.88, cy + span * 1.12);
    camera.position.copy(initPos);
    cameraRef.current = camera;
    defaultCamRef.current = { pos: initPos.clone(), target: target.clone() };

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.copy(target);
    controls.minDistance = Math.max(8, span * 0.35);
    controls.maxDistance = span * 6;
    controls.update();
    controlsRef.current = controls;

    // 3-point softbox lighting rig + studio floor disc & contact shadow
    const rigHandle = createStudioLightingRig(studioMode, target, [bw, thk + 8, bh]);
    scene.add(rigHandle.group);

    const floorY = -thk / 2 - 4;
    const floorSpan = span * 3.8;
    const floorGeo = new THREE.CircleGeometry(floorSpan * 0.5, 64);
    const floorMat = new THREE.MeshBasicMaterial({
      map: getStudioFloorTexture(studioMode) ?? undefined,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const floorDisc = new THREE.Mesh(floorGeo, floorMat);
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.set(cx, floorY, cy);
    scene.add(floorDisc);

    const shadowGeo = new THREE.PlaneGeometry(floorSpan, floorSpan);
    const shadowMat = new THREE.ShadowMaterial({
      opacity: studioMode === "light" ? 0.24 : 0.52,
      side: THREE.FrontSide,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(cx, floorY + 0.02, cy);
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const disposables: Array<{ dispose: () => void }> = [];
    const registerTex: THREE.Texture[] = [];

    // Beveled FR-4 Substrate with authentic fiberglass edge & pure weave solder mask (zero fake traces!)
    const maskInfo = MASK_COLORS[board.setup.maskColor];
    const pcbTex = getFr4MaskWeaveSet(maskInfo.hex, [
      Math.max(1, Math.round(bw / 20)),
      Math.max(1, Math.round(bh / 20)),
    ]);
    const maskColorObj = new THREE.Color(maskInfo.hex);
    const isLightMask = 0.2126 * maskColorObj.r + 0.7152 * maskColorObj.g + 0.0722 * maskColorObj.b > 0.62;

    const fr4EdgeMat = new THREE.MeshPhysicalMaterial({
      color: 0x8f7d4c,
      roughness: 0.84,
      metalness: 0.02,
    });
    const maskFaceMat = new THREE.MeshPhysicalMaterial({
      color: pcbTex ? 0xffffff : maskInfo.hex,
      map: pcbTex?.map ?? null,
      bumpMap: pcbTex?.bump ?? null,
      bumpScale: 0.04,
      roughnessMap: pcbTex?.rough ?? null,
      roughness: 0.56,
      metalness: 0.08,
      clearcoat: 0.16,
      clearcoatRoughness: 0.52,
      envMapIntensity: 0.82,
    });
    disposables.push(fr4EdgeMat, maskFaceMat);

    const boardCore = new THREE.Mesh(
      new RoundedBoxGeometry(bw, thk, bh, 2, Math.min(0.4, thk * 0.18)),
      fr4EdgeMat
    );
    boardCore.position.set(cx, 0, cy);
    boardCore.castShadow = true;
    boardCore.receiveShadow = true;
    scene.add(boardCore);

    const maskPlateGeo = new THREE.PlaneGeometry(bw - 0.12, bh - 0.12);
    const topMask = new THREE.Mesh(maskPlateGeo, maskFaceMat);
    topMask.rotation.x = -Math.PI / 2;
    topMask.position.set(cx, thk / 2 + 0.008, cy);
    topMask.receiveShadow = true;
    const botMask = new THREE.Mesh(maskPlateGeo, maskFaceMat);
    botMask.rotation.x = Math.PI / 2;
    botMask.position.set(cx, -thk / 2 - 0.008, cy);
    botMask.receiveShadow = true;
    scene.add(topMask, botMask);
    disposables.push(maskPlateGeo);

    // Real silkscreen overlay (reference designators + footprint outlines)
    const silkTex = buildBoardSilkOverlay(
      board,
      minX,
      minY,
      bw,
      bh,
      isLightMask ? "rgba(15, 23, 42, 0.88)" : "rgba(248, 250, 252, 0.92)"
    );
    if (silkTex) {
      registerTex.push(silkTex);
      const silkMat = new THREE.MeshBasicMaterial({
        map: silkTex,
        transparent: true,
        depthWrite: false,
      });
      const silkPlane = new THREE.Mesh(maskPlateGeo, silkMat);
      silkPlane.rotation.x = -Math.PI / 2;
      silkPlane.position.set(cx, thk / 2 + 0.055, cy);
      scene.add(silkPlane);
      disposables.push(silkMat);
    }

    // Copper tracks (with smooth rounded end caps), ENIG gold pads, and hollow drill holes
    if (showCopper) {
      const topTraceHex = new THREE.Color(maskInfo.hex).multiplyScalar(isLightMask ? 0.82 : 1.55);
      const fMat = new THREE.MeshPhysicalMaterial({
        color: topTraceHex,
        roughness: 0.28,
        metalness: 0.65,
        clearcoat: 0.65,
        clearcoatRoughness: 0.2,
      });
      const bMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(maskInfo.hex).multiplyScalar(isLightMask ? 0.78 : 1.38),
        roughness: 0.3,
        metalness: 0.6,
        clearcoat: 0.55,
      });
      const padMat = new THREE.MeshPhysicalMaterial({
        color: maskInfo.pad,
        roughness: 0.18,
        metalness: 0.95,
        envMapIntensity: 1.45,
      });
      const holeMat = new THREE.MeshBasicMaterial({ color: 0x0b0d12 });
      disposables.push(fMat, bMat, padMat, holeMat);

      for (const t of board.tracks) {
        const len = Math.hypot(t.x2 - t.x1, t.y2 - t.y1);
        if (len <= 0.01) continue;
        const yPos = t.layer === "B.Cu" ? -thk / 2 - 0.024 : thk / 2 + 0.024;
        const mat = t.layer === "B.Cu" ? bMat : fMat;
        const g = new THREE.BoxGeometry(len, 0.036, t.width);
        const m = new THREE.Mesh(g, mat);
        m.position.set((t.x1 + t.x2) / 2, yPos, (t.y1 + t.y2) / 2);
        m.rotation.y = -Math.atan2(t.y2 - t.y1, t.x2 - t.x1);
        scene.add(m);
        disposables.push(g);

        const capGeo = new THREE.CylinderGeometry(t.width / 2, t.width / 2, 0.036, 12);
        const c1 = new THREE.Mesh(capGeo, mat);
        c1.position.set(t.x1, yPos, t.y1);
        const c2 = new THREE.Mesh(capGeo, mat);
        c2.position.set(t.x2, yPos, t.y2);
        scene.add(c1, c2);
        disposables.push(capGeo);
      }

      for (const fp of board.footprints) {
        for (const pad of fp.pads) {
          const pos = padWorldPos(fp, pad);
          if (pad.type === "np_thru_hole") {
            const hR = (pad.drill ?? Math.min(pad.w, pad.h)) / 2;
            const hg = new THREE.CylinderGeometry(hR, hR, thk + 0.08, 20);
            const hm = new THREE.Mesh(hg, holeMat);
            hm.position.set(pos.x, 0, pos.y);
            scene.add(hm);
            disposables.push(hg);
            continue;
          }
          const isTht = pad.type === "thru_hole";
          const g =
            pad.shape === "circle"
              ? new THREE.CylinderGeometry(pad.w / 2, pad.w / 2, isTht ? thk + 0.07 : 0.045, 20)
              : new RoundedBoxGeometry(
                  pad.w,
                  isTht ? thk + 0.07 : 0.045,
                  pad.h,
                  1,
                  Math.min(0.18, Math.min(pad.w, pad.h) * 0.18)
                );
          const m = new THREE.Mesh(g, padMat);
          m.position.set(pos.x, isTht ? 0 : fp.side === "B" ? -thk / 2 - 0.025 : thk / 2 + 0.025, pos.y);
          m.rotation.y = -(fp.rotation * Math.PI) / 180;
          scene.add(m);
          disposables.push(g);

          if (isTht && pad.drill && pad.drill > 0.1) {
            const hg = new THREE.CylinderGeometry(pad.drill / 2, pad.drill / 2, thk + 0.1, 16);
            const hm = new THREE.Mesh(hg, holeMat);
            hm.position.set(pos.x, 0, pos.y);
            scene.add(hm);
            disposables.push(hg);
          }
        }
      }

      for (const v of board.vias) {
        const g = new THREE.CylinderGeometry(v.size / 2, v.size / 2, thk + 0.08, 20);
        const m = new THREE.Mesh(g, padMat);
        m.position.set(v.x, 0, v.y);
        scene.add(m);
        disposables.push(g);
        const hg = new THREE.CylinderGeometry(Math.max(0.1, v.drill / 2), Math.max(0.1, v.drill / 2), thk + 0.1, 14);
        const hm = new THREE.Mesh(hg, holeMat);
        hm.position.set(v.x, 0, v.y);
        scene.add(hm);
        disposables.push(hg);
      }
    }

    // Detailed 3D Component bodies
    if (showComponents) {
      const compGroup = new THREE.Group();
      const mats = {
        icBody: new THREE.MeshPhysicalMaterial({ color: 0x1b2029, roughness: 0.42, metalness: 0.08, clearcoat: 0.25 }),
        smdRes: new THREE.MeshPhysicalMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.12 }),
        smdCap: new THREE.MeshPhysicalMaterial({ color: 0xb0895c, roughness: 0.38, metalness: 0.05, clearcoat: 0.32 }),
        headerPlastic: new THREE.MeshPhysicalMaterial({ color: 0x15181e, roughness: 0.58, metalness: 0.04 }),
        silverMetal: new THREE.MeshPhysicalMaterial({ color: 0xd6dce5, roughness: 0.2, metalness: 0.94, envMapIntensity: 1.4 }),
        goldMetal: new THREE.MeshPhysicalMaterial({ color: 0xe6b83f, roughness: 0.18, metalness: 0.95, envMapIntensity: 1.45 }),
        ledRed: new THREE.MeshPhysicalMaterial({ color: 0xef4444, roughness: 0.12, metalness: 0.05, clearcoat: 1.0, transparent: true, opacity: 0.86 }),
        ledGreen: new THREE.MeshPhysicalMaterial({ color: 0x22c55e, roughness: 0.12, metalness: 0.05, clearcoat: 1.0, transparent: true, opacity: 0.86 }),
        tactMetal: new THREE.MeshPhysicalMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.9 }),
        silkDot: new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }),
      };
      Object.values(mats).forEach((m) => disposables.push(m));
      for (const fp of board.footprints) {
        addDetailedComponent(compGroup, fp, thk, mats);
      }
      scene.add(compGroup);
    }

    const handleResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 800;
      const nh = container.clientHeight || 540;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener("resize", handleResize);

    let raf = 0;
    const renderLoop = () => {
      raf = requestAnimationFrame(renderLoop);
      controls.update();
      renderer.render(scene, camera);
    };
    renderLoop();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      rigHandle.dispose();
      envHandle?.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      boardCore.geometry.dispose();
      disposables.forEach((d) => d.dispose());
      registerTex.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [board, showComponents, showCopper, studioMode]);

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
          <div className="flex items-center rounded-lg border border-border bg-background/60 p-0.5">
            <button
              type="button"
              onClick={() => setView("top")}
              data-testid="pcb-3d-top"
              className="rounded-md px-2.5 py-1 text-[11px] font-medium hover:bg-surface"
            >
              Top
            </button>
            <button
              type="button"
              onClick={() => setView("bottom")}
              data-testid="pcb-3d-bottom"
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium hover:bg-surface"
            >
              <FlipVertical2 className="h-3 w-3" /> Bottom
            </button>
            <button
              type="button"
              onClick={() => setView("iso")}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium hover:bg-surface"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>
          <button
            type="button"
            onClick={() => setStudioMode((m) => (m === "light" ? "dark" : "light"))}
            data-testid="pcb-3d-studio-theme"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background/40 px-2.5 py-1 text-[11px] font-medium hover:bg-surface-2"
          >
            {studioMode === "light" ? <Moon className="h-3 w-3" /> : <Sun className="h-3 w-3" />}
            {studioMode === "light" ? "Dark" : "Light"}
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
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 font-medium text-primary-fg hover:opacity-90"
        >
          <Camera className="h-3.5 w-3.5" /> PNG Screenshot
        </button>
      </div>

      {webglError ? (
        <div className="rounded-2xl border border-border bg-surface p-8 text-center text-xs text-muted">{webglError}</div>
      ) : (
        <div
          ref={containerRef}
          className={`h-[540px] w-full cursor-grab overflow-hidden rounded-2xl border border-border shadow-xl active:cursor-grabbing ${
            studioMode === "light" ? "bg-[#eef2f6]" : "bg-[#141820]"
          }`}
          data-testid="pcb-3d-canvas-wrap"
        />
      )}
    </div>
  );
}
