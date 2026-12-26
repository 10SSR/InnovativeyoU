export interface CatalogSkuMapping {
  skuKey: string;
  slugHint: string;
}

/**
 * Explicit mapping from Studio library keys to real SKUs in our catalogue (`data/products.seed.json`).
 * Never invent SKUs here. Parts absent from this map show as "Not sold by us yet".
 */
export const STUDIO_CATALOG_SKU_MAP: Record<string, CatalogSkuMapping | null> = {
  arduino_uno: { skuKey: "IYU-001", slugHint: "uno-r3-compatible-board-ch340" },
  arduino_nano: { skuKey: "IYU-003", slugHint: "nano-compatible-board" },
  esp32_devkit: { skuKey: "IYU-004", slugHint: "esp32-devkit-30-pin" },
  raspberry_pi_pico: { skuKey: "IYU-006", slugHint: "raspberry-pi-pico-with-headers-and-cable" },
  hc_sr04: { skuKey: "IYU-007", slugHint: "hc-sr04-ultrasonic-sensor" },
  ir_obstacle: { skuKey: "IYU-013", slugHint: "ir-obstacle-sensor-module" },
  mpu6050: { skuKey: "IYU-011", slugHint: "mpu6050-gyro-and-accelerometer" },
  l298n: { skuKey: "IYU-018", slugHint: "l298n-dual-motor-driver" },
  sg90_servo: { skuKey: "IYU-014", slugHint: "sg90-micro-servo" },
  n20_motor: { skuKey: "IYU-016", slugHint: "n20-gear-motor-600-rpm-6v" },
  wheel: null,
  cell_18650: { skuKey: "IYU-028", slugHint: "18650-cell-2200-mah" },
  holder_18650: { skuKey: "IYU-029", slugHint: "18650-single-cell-holder" },
  breadboard: { skuKey: "IYU-035", slugHint: "mb102-breadboard-830-points" },
  chassis_plate: null,
  standoff: null,
  screw: null,
  wire: null,
  battery_box: null,
  switch: null,
  box: null,
  cylinder: null,
  sphere: null,
  plate: null,
  tube: null,
  wing_plate: null,
  axle: null,
  shell_body: null,
};

export function getCatalogMappingForKey(libraryKey: string): CatalogSkuMapping | null {
  return STUDIO_CATALOG_SKU_MAP[libraryKey] ?? null;
}
