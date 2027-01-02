import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type StudioBackdropMode = "light" | "dark";

export interface StudioMaterialHint {
  libraryKey?: string;
  role?: string;
  label?: string;
  materialRole?: string;
  isFreeformShape?: boolean;
}

interface TextureCacheEntry {
  brushedMetalRough: THREE.CanvasTexture;
  brushedMetalBump: THREE.CanvasTexture;
  polymerRough: THREE.CanvasTexture;
  polymerBump: THREE.CanvasTexture;
  rubberBump: THREE.CanvasTexture;
  rubberRough: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  carbonBump: THREE.CanvasTexture;
  carbonRough: THREE.CanvasTexture;
  pcbByKey: Map<string, { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; rough: THREE.CanvasTexture }>;
  fr4WeaveByKey: Map<string, { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; rough: THREE.CanvasTexture }>;
  floorByMode: Map<StudioBackdropMode, THREE.CanvasTexture>;
  backdropByMode: Map<StudioBackdropMode, THREE.CanvasTexture>;
}

let cachedTextures: TextureCacheEntry | null = null;

function canUseCanvas(): boolean {
  return typeof document !== "undefined" && typeof document.createElement === "function";
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (!canUseCanvas()) return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  return [c, ctx];
}

function makeTexture(
  canvas: HTMLCanvasElement,
  opts: { repeat?: [number, number]; srgb?: boolean; clamp?: boolean } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  if (opts.srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.clamp) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  if (opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function getCache(): TextureCacheEntry | null {
  if (!canUseCanvas()) return null;
  if (cachedTextures) return cachedTextures;

  const rnd = seededRand(42019);

  // 1. Brushed aluminum / stainless grain
  const bmR = makeCanvas(256, 256);
  const bmB = makeCanvas(256, 256);
  if (!bmR || !bmB) return null;
  bmR[1].fillStyle = "#525252";
  bmR[1].fillRect(0, 0, 256, 256);
  bmB[1].fillStyle = "#808080";
  bmB[1].fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const streak = 70 + Math.floor(rnd() * 34);
    bmR[1].fillStyle = `rgb(${streak},${streak},${streak})`;
    bmR[1].fillRect(0, y, 256, 1);
    const bVal = 112 + Math.floor(rnd() * 32);
    bmB[1].fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bmB[1].fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 480; i++) {
    const x = Math.floor(rnd() * 256);
    const y = Math.floor(rnd() * 256);
    const len = 18 + Math.floor(rnd() * 68);
    const a = 0.08 + rnd() * 0.14;
    bmB[1].fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    bmB[1].fillRect(x, y, len, 1);
  }

  // 2. Matte injection-molded / fine 3D-printed polymer micro-grain
  const plR = makeCanvas(256, 256)!;
  const plB = makeCanvas(256, 256)!;
  plR[1].fillStyle = "#888888";
  plR[1].fillRect(0, 0, 256, 256);
  plB[1].fillStyle = "#808080";
  plB[1].fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    // Subtle layer/finish band
    const tone = 122 + Math.floor(Math.sin(y * 0.85) * 6 + rnd() * 10);
    plB[1].fillStyle = `rgb(${tone},${tone},${tone})`;
    plB[1].fillRect(0, y, 256, 2);
  }
  for (let i = 0; i < 2400; i++) {
    const x = Math.floor(rnd() * 256);
    const y = Math.floor(rnd() * 256);
    const g = 115 + Math.floor(rnd() * 36);
    plR[1].fillStyle = `rgb(${g},${g},${g})`;
    plR[1].fillRect(x, y, 2, 2);
    const bg = 108 + Math.floor(rnd() * 40);
    plB[1].fillStyle = `rgba(${bg},${bg},${bg},0.35)`;
    plB[1].fillRect(x, y, 2, 2);
  }

  // 3. Ribbed rubber / tire tread
  const rbB = makeCanvas(256, 256)!;
  const rbR = makeCanvas(256, 256)!;
  rbB[1].fillStyle = "#3c3c3c";
  rbB[1].fillRect(0, 0, 256, 256);
  rbR[1].fillStyle = "#d8d8d8";
  rbR[1].fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    rbB[1].fillStyle = "#b8b8b8";
    rbB[1].fillRect(0, y + 3, 256, 9);
    rbR[1].fillStyle = "#bebebe";
    rbR[1].fillRect(0, y + 3, 256, 9);
    // Chevron notch break
    rbB[1].fillStyle = "#484848";
    for (let x = ((y / 16) % 2) * 24; x < 256; x += 48) {
      rbB[1].fillRect(x, y + 2, 6, 11);
    }
  }
  for (let i = 0; i < 1600; i++) {
    const x = Math.floor(rnd() * 256);
    const y = Math.floor(rnd() * 256);
    const v = 185 + Math.floor(rnd() * 45);
    rbR[1].fillStyle = `rgba(${v},${v},${v},0.35)`;
    rbR[1].fillRect(x, y, 2, 2);
  }

  // 4. 2x2 Twill carbon fiber weave
  const cfM = makeCanvas(128, 128)!;
  const cfB = makeCanvas(128, 128)!;
  const cfR = makeCanvas(128, 128)!;
  const cell = 16;
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      const warp = ((gx + gy) & 2) === 0;
      const x0 = gx * cell;
      const y0 = gy * cell;
      const grad = warp
        ? cfM[1].createLinearGradient(x0, y0, x0 + cell, y0)
        : cfM[1].createLinearGradient(x0, y0, x0, y0 + cell);
      grad.addColorStop(0, warp ? "#1d2229" : "#2d343e");
      grad.addColorStop(0.5, warp ? "#38414d" : "#1c2026");
      grad.addColorStop(1, warp ? "#1c2026" : "#2f3640");
      cfM[1].fillStyle = grad;
      cfM[1].fillRect(x0, y0, cell, cell);

      cfB[1].fillStyle = warp ? "#b0b0b0" : "#5e5e5e";
      cfB[1].fillRect(x0 + 1, y0 + 1, cell - 2, cell - 2);
      cfR[1].fillStyle = warp ? "#505050" : "#909090";
      cfR[1].fillRect(x0, y0, cell, cell);
    }
  }

  cachedTextures = {
    brushedMetalRough: makeTexture(bmR[0], { repeat: [1.5, 1.5] }),
    brushedMetalBump: makeTexture(bmB[0], { repeat: [1.5, 1.5] }),
    polymerRough: makeTexture(plR[0], { repeat: [2, 2] }),
    polymerBump: makeTexture(plB[0], { repeat: [2, 2] }),
    rubberBump: makeTexture(rbB[0], { repeat: [2, 3] }),
    rubberRough: makeTexture(rbR[0], { repeat: [2, 3] }),
    carbonMap: makeTexture(cfM[0], { repeat: [4, 4], srgb: true }),
    carbonBump: makeTexture(cfB[0], { repeat: [4, 4] }),
    carbonRough: makeTexture(cfR[0], { repeat: [4, 4] }),
    pcbByKey: new Map(),
    fr4WeaveByKey: new Map(),
    floorByMode: new Map(),
    backdropByMode: new Map(),
  };
  return cachedTextures;
}

function adjustHex(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  c.r = Math.min(1, Math.max(0, c.r * factor));
  c.g = Math.min(1, Math.max(0, c.g * factor));
  c.b = Math.min(1, Math.max(0, c.b * factor));
  return `#${c.getHexString()}`;
}

export function getPcbTextureSet(
  maskHex: string,
  opts: { withSilkscreen?: boolean; repeat?: [number, number] } = {}
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; rough: THREE.CanvasTexture } | null {
  const cache = getCache();
  if (!cache) return null;
  const silkFlag = opts.withSilkscreen !== false ? "s" : "n";
  const rep = opts.repeat ?? [1, 1];
  const key = `${maskHex}|${silkFlag}|${rep[0]}x${rep[1]}`;
  const hit = cache.pcbByKey.get(key);
  if (hit) return hit;

  const size = 512;
  const mC = makeCanvas(size, size)!;
  const bC = makeCanvas(size, size)!;
  const rC = makeCanvas(size, size)!;
  const mCtx = mC[1];
  const bCtx = bC[1];
  const rCtx = rC[1];

  const cBase = new THREE.Color(maskHex);
  const lum = 0.2126 * cBase.r + 0.7152 * cBase.g + 0.0722 * cBase.b;
  const traceColor = lum > 0.65 ? adjustHex(maskHex, 0.9) : adjustHex(maskHex, 1.32);
  const weaveDark = adjustHex(maskHex, 0.92);
  const silkColor = lum > 0.65 ? "rgba(25, 32, 42, 0.72)" : "rgba(241, 245, 249, 0.72)";

  // Base FR-4 solder mask
  mCtx.fillStyle = maskHex;
  mCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#6e6e6e";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#7a7a7a";
  rCtx.fillRect(0, 0, size, size);

  // Subtle FR-4 fiberglass weave
  mCtx.fillStyle = weaveDark;
  mCtx.globalAlpha = 0.16;
  for (let i = 0; i < size; i += 8) {
    mCtx.fillRect(i, 0, 2, size);
    mCtx.fillRect(0, i, size, 2);
  }
  mCtx.globalAlpha = 1;

  // Deterministic PCB traces under solder mask (subtle relief + glossy mask over copper)
  const rnd = seededRand(maskHex.split("").reduce((a, ch) => a + ch.charCodeAt(0) * 31, 7));
  mCtx.strokeStyle = traceColor;
  bCtx.strokeStyle = "#adadad";
  rCtx.strokeStyle = "#525252";
  mCtx.lineCap = "round";
  mCtx.lineJoin = "round";
  bCtx.lineCap = "round";
  rCtx.lineCap = "round";

  for (let i = 0; i < 42; i++) {
    const x0 = Math.floor(rnd() * 32) * 16;
    const y0 = Math.floor(rnd() * 32) * 16;
    const seg1 = (2 + Math.floor(rnd() * 6)) * 16;
    const dir = rnd() > 0.5 ? 1 : -1;
    const horiz = rnd() > 0.45;
    const elbow = (1 + Math.floor(rnd() * 3)) * 16 * dir;
    const x1 = horiz ? x0 + seg1 * dir : x0;
    const y1 = horiz ? y0 : y0 + seg1 * dir;
    const x2 = x1 + elbow;
    const y2 = y1 + (horiz ? Math.abs(elbow) * dir : Math.abs(elbow) * (rnd() > 0.5 ? 1 : -1));
    const lw = rnd() > 0.72 ? 5 : 2.5;

    for (const ctx of [mCtx, bCtx, rCtx]) {
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  // Micro vias scattered cleanly
  for (let i = 0; i < 28; i++) {
    const vx = 24 + Math.floor(rnd() * 29) * 16;
    const vy = 24 + Math.floor(rnd() * 29) * 16;
    mCtx.fillStyle = "rgba(218, 178, 82, 0.78)";
    mCtx.beginPath();
    mCtx.arc(vx, vy, 3.2, 0, Math.PI * 2);
    mCtx.fill();
    mCtx.fillStyle = "#11161d";
    mCtx.beginPath();
    mCtx.arc(vx, vy, 1.4, 0, Math.PI * 2);
    mCtx.fill();
    bCtx.fillStyle = "#333333";
    bCtx.beginPath();
    bCtx.arc(vx, vy, 1.6, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Subtle silkscreen reference lines & border
  if (opts.withSilkscreen !== false) {
    mCtx.strokeStyle = silkColor;
    mCtx.fillStyle = silkColor;
    mCtx.lineWidth = 1.6;
    mCtx.strokeRect(10, 10, size - 20, size - 20);
    // Faint silkscreen ticks
    for (let i = 48; i < size - 48; i += 64) {
      mCtx.fillRect(i, 16, 2, 7);
      mCtx.fillRect(i, size - 23, 2, 7);
      mCtx.fillRect(16, i, 7, 2);
      mCtx.fillRect(size - 23, i, 7, 2);
    }
    // Corner mounting fiducials
    for (const [fx, fy] of [
      [26, 26],
      [size - 26, 26],
      [26, size - 26],
      [size - 26, size - 26],
    ] as const) {
      mCtx.beginPath();
      mCtx.arc(fx, fy, 7, 0, Math.PI * 2);
      mCtx.stroke();
    }
  }

  const entry = {
    map: makeTexture(mC[0], { repeat: rep, srgb: true }),
    bump: makeTexture(bC[0], { repeat: rep }),
    rough: makeTexture(rC[0], { repeat: rep }),
  };
  cache.pcbByKey.set(key, entry);
  return entry;
}

/**
 * Pure FR-4 fiberglass weave solder-mask texture (NO decorative fake traces or vias).
 * Used by PCB Studio 3D View so only the board's real tracks, pads, and vias appear.
 */
export function getFr4MaskWeaveSet(
  maskHex: string,
  repeat: [number, number] = [2, 2]
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; rough: THREE.CanvasTexture } | null {
  const cache = getCache();
  if (!cache) return null;
  const key = `${maskHex}|${repeat[0]}x${repeat[1]}`;
  const hit = cache.fr4WeaveByKey.get(key);
  if (hit) return hit;

  const size = 256;
  const mC = makeCanvas(size, size)!;
  const bC = makeCanvas(size, size)!;
  const rC = makeCanvas(size, size)!;
  const mCtx = mC[1];
  const bCtx = bC[1];
  const rCtx = rC[1];

  const weaveDark = adjustHex(maskHex, 0.88);
  const weaveLight = adjustHex(maskHex, 1.06);

  mCtx.fillStyle = maskHex;
  mCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#7c7c7c";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#969696";
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < size; i += 8) {
    mCtx.fillStyle = weaveDark;
    mCtx.globalAlpha = 0.14;
    mCtx.fillRect(i, 0, 2, size);
    mCtx.fillRect(0, i, size, 2);
    mCtx.fillStyle = weaveLight;
    mCtx.globalAlpha = 0.08;
    mCtx.fillRect(i + 4, 0, 2, size);
    mCtx.fillRect(0, i + 4, size, 2);

    bCtx.fillStyle = "#8a8a8a";
    bCtx.fillRect(i, 0, 2, size);
    bCtx.fillRect(0, i, size, 2);

    rCtx.fillStyle = "#a6a6a6";
    rCtx.fillRect(i, 0, 2, size);
    rCtx.fillRect(0, i, size, 2);
  }
  mCtx.globalAlpha = 1;

  const entry = {
    map: makeTexture(mC[0], { repeat, srgb: true }),
    bump: makeTexture(bC[0], { repeat }),
    rough: makeTexture(rC[0], { repeat }),
  };
  cache.fr4WeaveByKey.set(key, entry);
  return entry;
}

export function getStudioBackdropTexture(mode: StudioBackdropMode): THREE.CanvasTexture | null {
  const cache = getCache();
  if (!cache) return null;
  const hit = cache.backdropByMode.get(mode);
  if (hit) return hit;

  const c = makeCanvas(512, 512)!;
  const ctx = c[1];
  const grad = ctx.createRadialGradient(256, 210, 40, 256, 260, 420);
  if (mode === "light") {
    grad.addColorStop(0, "#f9fafc");
    grad.addColorStop(0.55, "#eef2f6");
    grad.addColorStop(1, "#dbe2ec");
  } else {
    grad.addColorStop(0, "#232936");
    grad.addColorStop(0.58, "#141820");
    grad.addColorStop(1, "#0b0e13");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = makeTexture(c[0], { srgb: true, clamp: true });
  cache.backdropByMode.set(mode, tex);
  return tex;
}

export function getStudioFloorTexture(mode: StudioBackdropMode): THREE.CanvasTexture | null {
  const cache = getCache();
  if (!cache) return null;
  const hit = cache.floorByMode.get(mode);
  if (hit) return hit;

  const size = 1024;
  const c = makeCanvas(size, size)!;
  const ctx = c[1];

  ctx.clearRect(0, 0, size, size);

  // Subtle architectural millimeter grid that softly fades into the studio cyclorama
  const step = 32;
  const major = 128;
  ctx.strokeStyle = mode === "light" ? "rgba(71, 85, 105, 0.065)" : "rgba(148, 163, 184, 0.075)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += step) {
    if (i % major === 0) continue;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.strokeStyle = mode === "light" ? "rgba(51, 65, 85, 0.125)" : "rgba(232, 176, 74, 0.13)";
  ctx.lineWidth = 1.25;
  for (let i = 0; i <= size; i += major) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Subtle center crosshair ticks
  ctx.strokeStyle = mode === "light" ? "rgba(37, 99, 235, 0.18)" : "rgba(232, 176, 74, 0.28)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(size / 2 - 42, size / 2);
  ctx.lineTo(size / 2 + 42, size / 2);
  ctx.moveTo(size / 2, size / 2 - 42);
  ctx.lineTo(size / 2, size / 2 + 42);
  ctx.stroke();

  // Radial alpha mask so edges dissolve invisibly into the background
  ctx.globalCompositeOperation = "destination-in";
  const mask = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size * 0.49);
  mask.addColorStop(0, "rgba(0,0,0,1)");
  mask.addColorStop(0.65, "rgba(0,0,0,0.68)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = "source-over";

  const tex = makeTexture(c[0], { srgb: true, clamp: true });
  cache.floorByMode.set(mode, tex);
  return tex;
}

export function configureStudioRenderer(
  renderer: THREE.WebGLRenderer,
  mode: StudioBackdropMode
): void {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = mode === "light" ? 0.9 : 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}

export function createStudioEnvironment(
  renderer: THREE.WebGLRenderer
): { envMap: THREE.Texture; dispose: () => void } | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const room = new RoomEnvironment();
    const rt = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    return {
      envMap: rt.texture,
      dispose: () => {
        rt.dispose();
      },
    };
  } catch {
    return null;
  }
}

export function createStudioLightingRig(
  mode: StudioBackdropMode,
  center: THREE.Vector3,
  boundsSize: [number, number, number]
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  group.name = "studio-lighting-rig";

  const maxDim = Math.max(80, Math.max(...boundsSize));
  const span = Math.max(180, maxDim * 1.45);

  const hemi =
    mode === "light"
      ? new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.5)
      : new THREE.HemisphereLight(0xe2e8f0, 0x1e2430, 0.54);
  group.add(hemi);

  // Side-offset soft key prevents blown-out specular glare straight into the camera on flat PCB/chassis decks
  const key = new THREE.DirectionalLight(mode === "light" ? 0xfff8ee : 0xfff3df, mode === "light" ? 1.65 : 2.05);
  key.position.set(center.x + span * 1.45, center.y + span * 1.38, center.z + span * 0.42);
  key.castShadow = true;
  key.shadow.mapSize.width = 2048;
  key.shadow.mapSize.height = 2048;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = span * 6;
  const sh = span * 1.05;
  key.shadow.camera.left = -sh;
  key.shadow.camera.right = sh;
  key.shadow.camera.top = sh;
  key.shadow.camera.bottom = -sh;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = Math.max(0.02, maxDim * 0.002);
  key.shadow.radius = 3.2;
  group.add(key);

  const fill = new THREE.DirectionalLight(mode === "light" ? 0xe0ecff : 0x93c5fd, mode === "light" ? 0.52 : 0.62);
  fill.position.set(center.x - span * 1.2, center.y + span * 0.65, center.z + span * 0.5);
  group.add(fill);

  const rim = new THREE.DirectionalLight(mode === "light" ? 0xffffff : 0xdbeafe, mode === "light" ? 0.68 : 0.85);
  rim.position.set(center.x - span * 0.8, center.y + span * 0.9, center.z - span * 1.35);
  group.add(rim);

  return {
    group,
    dispose: () => {
      key.shadow.map?.dispose();
    },
  };
}

function classifyMeshFinish(
  mesh: THREE.Mesh,
  mat: THREE.MeshStandardMaterial,
  hint: StudioMaterialHint
): "glass" | "pcb" | "carbon" | "metal" | "rubber" | "polymer_gloss" | "polymer_matte" {
  if (mat.transparent && mat.opacity < 0.82) return "glass";
  if (hint.materialRole === "glass") return "glass";

  const key = (hint.libraryKey ?? "").toLowerCase();
  const role = (hint.role ?? "").toLowerCase();
  const label = (hint.label ?? "").toLowerCase();
  const mRole = (hint.materialRole ?? "").toLowerCase();

  // Geometry proportions help tell a flat PCB board from chips/headers on the same part!
  mesh.geometry.computeBoundingBox();
  const bb = mesh.geometry.boundingBox;
  let dx = 10;
  let dy = 10;
  let dz = 10;
  if (bb) {
    dx = Math.max(0.01, bb.max.x - bb.min.x);
    dy = Math.max(0.01, bb.max.y - bb.min.y);
    dz = Math.max(0.01, bb.max.z - bb.min.z);
  }
  const isFlatPlate = dy < Math.min(dx, dz) * 0.35 && Math.max(dx, dz) > 10;

  if (mat.metalness >= 0.55 || mRole === "metal") return "metal";

  if (mRole === "rubber" || key.includes("wheel") || key.includes("tire") || key.includes("tread")) {
    const hsl = { h: 0, s: 0, l: 0 };
    mat.color.getHSL(hsl);
    if (hsl.l < 0.28 && hsl.s < 0.25) return "rubber";
  }

  if (
    isFlatPlate &&
    (key.includes("frame_x") || key.includes("frame_hex") || key.includes("quad_frame"))
  ) {
    return "carbon";
  }

  if (
    isFlatPlate &&
    (role === "controller" ||
      role === "driver" ||
      role === "sensor" ||
      key.includes("arduino") ||
      key.includes("esp32") ||
      key.includes("pico") ||
      key.includes("l298") ||
      key.includes("pcb") ||
      key.includes("esc") ||
      key.includes("flight_controller") ||
      label.includes("pcb"))
  ) {
    const hsl = { h: 0, s: 0, l: 0 };
    mat.color.getHSL(hsl);
    // Avoid turning white/yellow silkscreens or grey plates into solder mask
    if (hsl.l < 0.62) return "pcb";
  }

  if (mRole === "accent" || key.includes("servo") || key.includes("prop")) {
    return "polymer_gloss";
  }

  if (mat.roughness <= 0.38) return "polymer_gloss";
  return "polymer_matte";
}

/**
 * Upgrades a mesh's MeshStandardMaterial into a richer, physically-based
 * MeshPhysicalMaterial with subtle procedural CanvasTextures (no external assets).
 * Works safely in Node/Vitest (skips CanvasTexture creation when document is absent).
 */
export function upgradePartMaterialsForStudio(
  obj: THREE.Object3D,
  hint: StudioMaterialHint
): void {
  const cache = getCache();

  obj.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (child.userData?.isCadEdge) return;
    if (Array.isArray(child.material)) return;
    const orig = child.material;
    if (!(orig instanceof THREE.MeshStandardMaterial) || orig instanceof THREE.MeshPhysicalMaterial) {
      return;
    }

    const finish = classifyMeshFinish(child, orig, hint);
    const hex = `#${orig.color.getHexString()}`;

    const phys = new THREE.MeshPhysicalMaterial({
      color: orig.color.clone(),
      emissive: orig.emissive.clone(),
      emissiveIntensity: orig.emissiveIntensity,
      roughness: orig.roughness,
      metalness: orig.metalness,
      transparent: orig.transparent,
      opacity: orig.opacity,
      side: orig.side,
      wireframe: orig.wireframe,
    });

    switch (finish) {
      case "glass": {
        phys.roughness = 0.08;
        phys.metalness = 0.05;
        phys.clearcoat = 1.0;
        phys.clearcoatRoughness = 0.05;
        phys.reflectivity = 0.92;
        phys.envMapIntensity = 1.35;
        break;
      }
      case "pcb": {
        phys.roughness = 0.42;
        phys.metalness = 0.14;
        phys.clearcoat = 0.45;
        phys.clearcoatRoughness = 0.28;
        phys.envMapIntensity = 1.1;
        const pcbTex = getPcbTextureSet(hex, { withSilkscreen: true });
        if (pcbTex) {
          phys.color.setHex(0xffffff);
          phys.map = pcbTex.map;
          phys.bumpMap = pcbTex.bump;
          phys.bumpScale = 0.22;
          phys.roughnessMap = pcbTex.rough;
        }
        break;
      }
      case "carbon": {
        phys.roughness = 0.36;
        phys.metalness = 0.22;
        phys.clearcoat = 0.58;
        phys.clearcoatRoughness = 0.22;
        phys.envMapIntensity = 1.2;
        if (cache) {
          phys.color.setHex(0xdbe2ec);
          phys.map = cache.carbonMap;
          phys.bumpMap = cache.carbonBump;
          phys.bumpScale = 0.18;
          phys.roughnessMap = cache.carbonRough;
        }
        break;
      }
      case "metal": {
        phys.metalness = Math.max(0.84, orig.metalness);
        phys.roughness = Math.min(0.32, Math.max(0.18, orig.roughness));
        phys.envMapIntensity = 1.35;
        if (cache) {
          phys.bumpMap = cache.brushedMetalBump;
          phys.bumpScale = 0.08;
          phys.roughnessMap = cache.brushedMetalRough;
        }
        break;
      }
      case "rubber": {
        phys.metalness = 0.02;
        phys.roughness = 0.88;
        phys.envMapIntensity = 0.65;
        if (cache) {
          phys.bumpMap = cache.rubberBump;
          phys.bumpScale = 0.42;
          phys.roughnessMap = cache.rubberRough;
        }
        break;
      }
      case "polymer_gloss": {
        phys.metalness = Math.min(0.12, orig.metalness);
        phys.roughness = Math.max(0.28, Math.min(0.42, orig.roughness));
        phys.clearcoat = 0.42;
        phys.clearcoatRoughness = 0.22;
        phys.envMapIntensity = 1.05;
        if (cache) {
          phys.bumpMap = cache.polymerBump;
          phys.bumpScale = 0.04;
        }
        break;
      }
      case "polymer_matte": {
        phys.metalness = Math.min(0.06, orig.metalness);
        phys.roughness = Math.max(0.56, Math.min(0.76, orig.roughness));
        phys.clearcoat = 0.08;
        phys.clearcoatRoughness = 0.52;
        phys.envMapIntensity = 0.85;
        if (cache) {
          phys.bumpMap = cache.polymerBump;
          phys.bumpScale = 0.1;
          phys.roughnessMap = cache.polymerRough;
        }
        break;
      }
    }

    // Preserve original color hex before map whitening so Hidden Line / Shaded round-trips cleanly
    child.userData._origColor = orig.color.getHex();
    child.userData._origMatColorWithMap = phys.color.getHex();
    child.userData._origMap = phys.map;
    child.userData._origOpacity = phys.opacity;
    child.userData._origTransparent = phys.transparent;
    child.userData._origMatSaved = true;

    child.material = phys;
    orig.dispose();
  });
}
