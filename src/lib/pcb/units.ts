/**
 * Exact integer nanometer units for PCB Studio.
 * All internal geometry is stored in millimeters for JSON readability,
 * and converted to/from integer nanometers (1 mm = 1,000,000 nm) for exact checks.
 */

export const NM_PER_MM = 1_000_000;
export const NM_PER_MIL = 25_400; // 1 mil = 0.0254 mm exactly
export const MM_PER_MIL = 0.0254;
export const MIL_PER_MM = 1 / 0.0254;

export type UnitMode = "mm" | "mil";

export function mmToNm(mm: number): number {
  return Math.round(mm * NM_PER_MM);
}

export function nmToMm(nm: number): number {
  return nm / NM_PER_MM;
}

export function milToMm(mil: number): number {
  return mil * MM_PER_MIL;
}

export function mmToMil(mm: number): number {
  return mm * MIL_PER_MM;
}

export function milToNm(mil: number): number {
  return Math.round(mil * NM_PER_MIL);
}

export function nmToMil(nm: number): number {
  return nm / NM_PER_MIL;
}

export function snapMm(valueMm: number, gridMm: number): number {
  if (!gridMm || gridMm <= 0) return valueMm;
  const gNm = mmToNm(gridMm);
  const vNm = mmToNm(valueMm);
  return nmToMm(Math.round(vNm / gNm) * gNm);
}

export function roundMm(valueMm: number, decimals = 4): number {
  const f = 10 ** decimals;
  return Math.round(valueMm * f) / f;
}

export function formatCoord(valueMm: number, unit: UnitMode, includeSuffix = true): string {
  if (unit === "mil") {
    const val = mmToMil(valueMm).toFixed(1);
    return includeSuffix ? `${val} mil` : val;
  }
  const val = valueMm.toFixed(3);
  return includeSuffix ? `${val} mm` : val;
}

export const PCB_GRID_PRESETS_MM = [2.54, 1.27, 1.0, 0.5, 0.25, 0.1, 0.05] as const;
export const SCHEMATIC_GRID_PRESETS_MM = [2.54, 1.27, 0.635] as const;
export const TRACK_WIDTH_PRESETS_MM = [0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.8, 1.0, 1.5, 2.0] as const;
export const VIA_PRESETS_MM = [
  { label: "0.45 / 0.2 mm", size: 0.45, drill: 0.2 },
  { label: "0.6 / 0.3 mm", size: 0.6, drill: 0.3 },
  { label: "0.8 / 0.4 mm", size: 0.8, drill: 0.4 },
  { label: "1.0 / 0.5 mm", size: 1.0, drill: 0.5 },
  { label: "1.2 / 0.6 mm", size: 1.2, drill: 0.6 },
] as const;
