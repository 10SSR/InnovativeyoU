/**
 * Shared verified/unverified material & servo constants.
 * Per rules: every typical value carries `source` and `verified: false` unless truly verified,
 * and is shown in the UI as "typical value, check your datasheet".
 */

export interface MaterialProperty {
  key: string;
  name: string;
  yieldStrengthMpa: number;
  youngsModulusGpa: number;
  densityKgM3: number;
  shearStrengthMpa: number;
  is3dPrinted: boolean;
  /** Typical knockdown factor when loaded across Z layers (editable by user) */
  defaultLayerKnockdown: number;
  source: string;
  verified: false;
}

export const DEFAULT_MATERIALS: MaterialProperty[] = [
  { key: "pla", name: "PLA (3D printed)", yieldStrengthMpa: 50, youngsModulusGpa: 3.0, densityKgM3: 1240, shearStrengthMpa: 30, is3dPrinted: true, defaultLayerKnockdown: 0.55, source: "Typical FDM datasheet range — check your spool datasheet", verified: false },
  { key: "petg", name: "PETG (3D printed)", yieldStrengthMpa: 45, youngsModulusGpa: 2.1, densityKgM3: 1270, shearStrengthMpa: 28, is3dPrinted: true, defaultLayerKnockdown: 0.65, source: "Typical FDM datasheet range — check your spool datasheet", verified: false },
  { key: "abs", name: "ABS (3D printed)", yieldStrengthMpa: 40, youngsModulusGpa: 2.0, densityKgM3: 1040, shearStrengthMpa: 24, is3dPrinted: true, defaultLayerKnockdown: 0.55, source: "Typical FDM datasheet range — check your spool datasheet", verified: false },
  { key: "nylon", name: "Nylon / PA (3D printed)", yieldStrengthMpa: 55, youngsModulusGpa: 1.8, densityKgM3: 1140, shearStrengthMpa: 32, is3dPrinted: true, defaultLayerKnockdown: 0.65, source: "Typical FDM datasheet range — check your spool datasheet", verified: false },
  { key: "acrylic", name: "Acrylic (PMMA cast sheet)", yieldStrengthMpa: 65, youngsModulusGpa: 3.1, densityKgM3: 1180, shearStrengthMpa: 38, is3dPrinted: false, defaultLayerKnockdown: 1.0, source: "Typical cast PMMA sheet — check supplier datasheet", verified: false },
  { key: "al6061", name: "Aluminium 6061-T6", yieldStrengthMpa: 276, youngsModulusGpa: 68.9, densityKgM3: 2700, shearStrengthMpa: 207, is3dPrinted: false, defaultLayerKnockdown: 1.0, source: "Typical ASM handbook value — verify temper & cert", verified: false },
  { key: "mild_steel", name: "Mild Steel (A36 / IS 2062)", yieldStrengthMpa: 250, youngsModulusGpa: 200.0, densityKgM3: 7850, shearStrengthMpa: 145, is3dPrinted: false, defaultLayerKnockdown: 1.0, source: "Typical structural steel value — verify grade", verified: false },
  { key: "plywood", name: "Plywood (birch typical)", yieldStrengthMpa: 30, youngsModulusGpa: 9.0, densityKgM3: 680, shearStrengthMpa: 8, is3dPrinted: false, defaultLayerKnockdown: 1.0, source: "Typical birch plywood — varies with ply direction", verified: false },
];

export interface ServoOption {
  key: string;
  name: string;
  skuHint: string | null;
  stallTorqueKgCm: number;
  source: string;
  verified: false;
}

export const DEFAULT_SERVO_OPTIONS: ServoOption[] = [
  { key: "sg90", name: "SG90 micro servo (9g)", skuHint: "IYU-014", stallTorqueKgCm: 1.8, source: "Typical value at 4.8–5V, check your datasheet", verified: false },
  { key: "mg90s", name: "MG90S metal-gear micro servo", skuHint: null, stallTorqueKgCm: 2.2, source: "Typical value at 4.8–6V, check your datasheet", verified: false },
  { key: "mg996r", name: "MG996R standard servo", skuHint: "IYU-015", stallTorqueKgCm: 9.4, source: "Typical value at 4.8V (higher at 6V), check your datasheet", verified: false },
  { key: "ds3218", name: "DS3218 20kg class servo", skuHint: null, stallTorqueKgCm: 20.0, source: "Typical value at 6.8V, check your datasheet", verified: false },
];

export const PRINT_FILAMENTS = [
  { key: "pla", name: "PLA", densityGCm3: 1.24, nozzleTempC: 205, bedTempC: 60, speedMmS: 60, verified: false as const, source: "Typical default, check spool" },
  { key: "petg", name: "PETG", densityGCm3: 1.27, nozzleTempC: 235, bedTempC: 80, speedMmS: 45, verified: false as const, source: "Typical default, check spool" },
  { key: "abs", name: "ABS", densityGCm3: 1.04, nozzleTempC: 245, bedTempC: 100, speedMmS: 50, verified: false as const, source: "Typical default, check spool" },
  { key: "tpu", name: "TPU", densityGCm3: 1.21, nozzleTempC: 225, bedTempC: 50, speedMmS: 25, verified: false as const, source: "Typical default, check spool" },
];
