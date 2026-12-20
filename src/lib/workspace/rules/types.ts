export type DesignCheckStatus = "pass" | "warn" | "fail";

export type PinRole =
  | "power"
  | "ground"
  | "gpio"
  | "input_only"
  | "reserved"
  | "i2c"
  | "spi"
  | "uart"
  | "analog"
  | "pwm"
  | "other";

export interface PinSpec {
  name: string;
  role: PinRole;
  maxCurrentMa?: number | null;
  note?: string;
}

export interface PartPinProfile {
  sku: string;
  partName: string;
  verified: boolean;
  componentRole:
    | "mcu"
    | "sensor"
    | "motor"
    | "motor_driver"
    | "power_supply"
    | "battery"
    | "comm"
    | "actuator"
    | "passive"
    | "regulator"
    | "other";
  logicLevelV: number | null;
  operatingVoltageMinV: number | null;
  operatingVoltageMaxV: number | null;
  typicalCurrentMa: number | null;
  maxCurrentMa: number | null;
  supplyMaxCurrentMa: number | null;
  outputVoltageV?: number | null;
  batteryCapacityMah?: number | null;
  isRegulatorOrDriver?: boolean;
  sourceNote: string;
  pins: PinSpec[];
  updatedAt?: string;
}

export interface DesignCheckBomPart {
  id: string;
  sku: string | null;
  name: string;
  qty: number;
  role?: string | null;
  pinData: PartPinProfile | null;
}

export interface DesignCheckConnection {
  id: string;
  fromPart: string;
  fromPin: string;
  toPart: string;
  toPin: string;
  role: "power" | "ground" | "signal" | "i2c" | "spi" | "uart" | "pwm" | "other";
  railVoltageV?: number | null;
}

export interface DesignCheckPartRef {
  part: string;
  pin?: string;
}

export interface DesignCheckResult {
  id: string;
  rule: string;
  status: DesignCheckStatus;
  title: string;
  explanation: string;
  partsInvolved: DesignCheckPartRef[];
  suggestedFix?: string;
  numbers?: string;
  assumptions?: string;
  notVerified?: boolean;
}

export interface DesignCheckReport {
  results: DesignCheckResult[];
  counts: {
    pass: number;
    warn: number;
    fail: number;
    notVerified: number;
  };
  totals: {
    typicalCurrentMa: number;
    maxCurrentMa: number;
    supplyMaxCurrentMa: number | null;
    estimatedRuntimeHours: number | null;
  };
}
