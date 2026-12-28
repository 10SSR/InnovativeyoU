export type TerminalKind =
  | "power_in"
  | "power_out"
  | "ground"
  | "digital"
  | "pwm"
  | "analog"
  | "i2c"
  | "uart"
  | "spi"
  | "motor_out"
  | "motor_in";

export interface TerminalDef {
  name: string;
  kind: TerminalKind;
  /** Offset relative to part bounding box size [-0.5 .. +0.5] along X, Y, Z. */
  relPos: [number, number, number];
  voltageV?: number;
  maxCurrentA?: number;
  /** If true, this terminal actively drives a signal/power output. */
  isOutput?: boolean;
}

export interface PartElectricalProfile {
  libraryKey: string;
  isElectronic: boolean;
  category:
    | "controller"
    | "power"
    | "switch"
    | "regulator"
    | "driver"
    | "esc"
    | "motor_dc"
    | "motor_brushless"
    | "servo"
    | "sensor"
    | "receiver"
    | "display"
    | "actuator_aux"
    | "mechanical";
  logicVoltageV?: number;
  supplyVoltageV?: number;
  maxCurrentA?: number;
  digitalPins?: string[];
  pwmPins?: string[];
  analogPins?: string[];
  supportsWifiBle?: boolean;
  isLithium?: boolean;
  terminals: TerminalDef[];
}

const DEFAULT_DC_MOTOR_TERMINALS: TerminalDef[] = [
  { name: "M+", kind: "motor_in", relPos: [-0.45, 0, -0.2], voltageV: 7.4 },
  { name: "M-", kind: "motor_in", relPos: [-0.45, 0, 0.2], voltageV: 7.4 },
];

const DEFAULT_BLDC_TERMINALS: TerminalDef[] = [
  { name: "A", kind: "motor_in", relPos: [0, -0.45, -0.25], voltageV: 14.8 },
  { name: "B", kind: "motor_in", relPos: [0, -0.45, 0], voltageV: 14.8 },
  { name: "C", kind: "motor_in", relPos: [0, -0.45, 0.25], voltageV: 14.8 },
];

const NANO_TERMINALS: TerminalDef[] = [
  { name: "5V", kind: "power_out", relPos: [0.35, 0.48, -0.45], voltageV: 5, maxCurrentA: 0.4, isOutput: true },
  { name: "VIN", kind: "power_in", relPos: [0.45, 0.48, -0.45], voltageV: 7.4 },
  { name: "GND", kind: "ground", relPos: [0.22, 0.48, -0.45], voltageV: 0 },
  { name: "D2", kind: "digital", relPos: [-0.35, 0.48, 0.45], voltageV: 5 },
  { name: "D3", kind: "pwm", relPos: [-0.24, 0.48, 0.45], voltageV: 5 },
  { name: "D4", kind: "digital", relPos: [-0.14, 0.48, 0.45], voltageV: 5 },
  { name: "D5", kind: "pwm", relPos: [-0.04, 0.48, 0.45], voltageV: 5 },
  { name: "D6", kind: "pwm", relPos: [0.06, 0.48, 0.45], voltageV: 5 },
  { name: "D7", kind: "digital", relPos: [0.16, 0.48, 0.45], voltageV: 5 },
  { name: "D8", kind: "digital", relPos: [0.26, 0.48, 0.45], voltageV: 5 },
  { name: "D9", kind: "pwm", relPos: [0.36, 0.48, 0.45], voltageV: 5 },
  { name: "D10", kind: "pwm", relPos: [0.44, 0.48, 0.45], voltageV: 5 },
  { name: "D11", kind: "pwm", relPos: [0.44, 0.48, 0.25], voltageV: 5 },
  { name: "D12", kind: "digital", relPos: [0.44, 0.48, 0.05], voltageV: 5 },
  { name: "D13", kind: "digital", relPos: [0.44, 0.48, -0.15], voltageV: 5 },
  { name: "A0", kind: "analog", relPos: [-0.35, 0.48, -0.45], voltageV: 5 },
  { name: "A1", kind: "analog", relPos: [-0.24, 0.48, -0.45], voltageV: 5 },
  { name: "A2", kind: "analog", relPos: [-0.14, 0.48, -0.45], voltageV: 5 },
  { name: "A3", kind: "analog", relPos: [-0.04, 0.48, -0.45], voltageV: 5 },
  { name: "SDA", kind: "i2c", relPos: [0.06, 0.48, -0.45], voltageV: 5 },
  { name: "SCL", kind: "i2c", relPos: [0.14, 0.48, -0.45], voltageV: 5 },
];

const ESP32_TERMINALS: TerminalDef[] = [
  { name: "3V3", kind: "power_out", relPos: [0.38, 0.48, -0.45], voltageV: 3.3, maxCurrentA: 0.5, isOutput: true },
  { name: "VIN", kind: "power_in", relPos: [0.46, 0.48, -0.45], voltageV: 5 },
  { name: "GND", kind: "ground", relPos: [0.26, 0.48, -0.45], voltageV: 0 },
  { name: "GPIO12", kind: "pwm", relPos: [-0.4, 0.48, 0.45], voltageV: 3.3 },
  { name: "GPIO13", kind: "pwm", relPos: [-0.3, 0.48, 0.45], voltageV: 3.3 },
  { name: "GPIO14", kind: "pwm", relPos: [-0.2, 0.48, 0.45], voltageV: 3.3 },
  { name: "GPIO16", kind: "uart", relPos: [-0.1, 0.48, 0.45], voltageV: 3.3 },
  { name: "GPIO17", kind: "uart", relPos: [0, 0.48, 0.45], voltageV: 3.3 },
  { name: "GPIO18", kind: "pwm", relPos: [0.1, 0.48, 0.45], voltageV: 3.3 },
  { name: "GPIO19", kind: "pwm", relPos: [0.2, 0.48, 0.45], voltageV: 3.3 },
  { name: "SDA", kind: "i2c", relPos: [0.3, 0.48, 0.45], voltageV: 3.3 },
  { name: "SCL", kind: "i2c", relPos: [0.4, 0.48, 0.45], voltageV: 3.3 },
  { name: "GPIO25", kind: "pwm", relPos: [-0.38, 0.48, -0.45], voltageV: 3.3 },
  { name: "GPIO26", kind: "pwm", relPos: [-0.26, 0.48, -0.45], voltageV: 3.3 },
  { name: "GPIO27", kind: "pwm", relPos: [-0.14, 0.48, -0.45], voltageV: 3.3 },
  { name: "GPIO32", kind: "analog", relPos: [-0.02, 0.48, -0.45], voltageV: 3.3 },
  { name: "GPIO33", kind: "analog", relPos: [0.08, 0.48, -0.45], voltageV: 3.3 },
  { name: "GPIO34", kind: "analog", relPos: [0.18, 0.48, -0.45], voltageV: 3.3 },
];

const FC_TERMINALS: TerminalDef[] = [
  { name: "VBAT", kind: "power_in", relPos: [-0.46, 0.48, -0.25], voltageV: 14.8 },
  { name: "5V", kind: "power_out", relPos: [0.46, 0.48, -0.35], voltageV: 5, maxCurrentA: 2.0, isOutput: true },
  { name: "GND", kind: "ground", relPos: [-0.46, 0.48, 0.25], voltageV: 0 },
  { name: "ESC_SIG", kind: "pwm", relPos: [-0.1, 0.48, 0.45], voltageV: 3.3 },
  { name: "RX_UART", kind: "uart", relPos: [0.35, 0.48, 0.45], voltageV: 3.3 },
  { name: "CAM_IN", kind: "analog", relPos: [0.45, 0.48, 0.15], voltageV: 5 },
  { name: "SDA", kind: "i2c", relPos: [0.22, 0.48, -0.45], voltageV: 3.3 },
  { name: "SCL", kind: "i2c", relPos: [0.1, 0.48, -0.45], voltageV: 3.3 },
];

export const PART_ELECTRICAL_PROFILES: Record<string, PartElectricalProfile> = {
  arduino_nano: {
    libraryKey: "arduino_nano",
    isElectronic: true,
    category: "controller",
    logicVoltageV: 5,
    supplyVoltageV: 5,
    digitalPins: ["D2", "D4", "D7", "D8", "D12", "D13"],
    pwmPins: ["D3", "D5", "D6", "D9", "D10", "D11"],
    analogPins: ["A0", "A1", "A2", "A3"],
    supportsWifiBle: false,
    terminals: NANO_TERMINALS,
  },
  arduino_uno: {
    libraryKey: "arduino_uno",
    isElectronic: true,
    category: "controller",
    logicVoltageV: 5,
    supplyVoltageV: 5,
    digitalPins: ["D2", "D4", "D7", "D8", "D12", "D13"],
    pwmPins: ["D3", "D5", "D6", "D9", "D10", "D11"],
    analogPins: ["A0", "A1", "A2", "A3"],
    supportsWifiBle: false,
    terminals: NANO_TERMINALS,
  },
  esp32_devkit: {
    libraryKey: "esp32_devkit",
    isElectronic: true,
    category: "controller",
    logicVoltageV: 3.3,
    supplyVoltageV: 5,
    digitalPins: ["GPIO16", "GPIO17"],
    pwmPins: ["GPIO12", "GPIO13", "GPIO14", "GPIO18", "GPIO19", "GPIO25", "GPIO26", "GPIO27"],
    analogPins: ["GPIO32", "GPIO33", "GPIO34"],
    supportsWifiBle: true,
    terminals: ESP32_TERMINALS,
  },
  pi_pico: {
    libraryKey: "pi_pico",
    isElectronic: true,
    category: "controller",
    logicVoltageV: 3.3,
    supplyVoltageV: 5,
    digitalPins: ["GPIO16", "GPIO17"],
    pwmPins: ["GPIO12", "GPIO13", "GPIO14", "GPIO18", "GPIO19"],
    analogPins: ["GPIO32", "GPIO33"],
    supportsWifiBle: false,
    terminals: ESP32_TERMINALS,
  },
  flight_controller_board: {
    libraryKey: "flight_controller_board",
    isElectronic: true,
    category: "controller",
    logicVoltageV: 3.3,
    supplyVoltageV: 14.8,
    digitalPins: ["RX_UART"],
    pwmPins: ["ESC_SIG"],
    analogPins: ["CAM_IN"],
    supportsWifiBle: false,
    terminals: FC_TERMINALS,
  },
  holder_18650: {
    libraryKey: "holder_18650",
    isElectronic: true,
    category: "power",
    supplyVoltageV: 7.4,
    maxCurrentA: 6,
    isLithium: true,
    terminals: [
      { name: "BAT+", kind: "power_out", relPos: [0.46, 0.25, -0.2], voltageV: 7.4, maxCurrentA: 6, isOutput: true },
      { name: "BAT-", kind: "ground", relPos: [0.46, 0.25, 0.2], voltageV: 0 },
    ],
  },
  battery_lipo: {
    libraryKey: "battery_lipo",
    isElectronic: true,
    category: "power",
    supplyVoltageV: 14.8,
    maxCurrentA: 45,
    isLithium: true,
    terminals: [
      { name: "BAT+", kind: "power_out", relPos: [-0.46, 0.2, -0.22], voltageV: 14.8, maxCurrentA: 45, isOutput: true },
      { name: "BAT-", kind: "ground", relPos: [-0.46, 0.2, 0.22], voltageV: 0 },
    ],
  },
  battery_box: {
    libraryKey: "battery_box",
    isElectronic: true,
    category: "power",
    supplyVoltageV: 6,
    maxCurrentA: 3,
    isLithium: false,
    terminals: [
      { name: "BAT+", kind: "power_out", relPos: [0.46, 0.2, -0.2], voltageV: 6, maxCurrentA: 3, isOutput: true },
      { name: "BAT-", kind: "ground", relPos: [0.46, 0.2, 0.2], voltageV: 0 },
    ],
  },
  toggle_switch: {
    libraryKey: "toggle_switch",
    isElectronic: true,
    category: "switch",
    terminals: [
      { name: "IN", kind: "power_in", relPos: [-0.45, 0.2, 0], voltageV: 7.4 },
      { name: "OUT", kind: "power_out", relPos: [0.45, 0.2, 0], voltageV: 7.4, isOutput: true },
    ],
  },
  buck_converter: {
    libraryKey: "buck_converter",
    isElectronic: true,
    category: "regulator",
    supplyVoltageV: 5,
    maxCurrentA: 3,
    terminals: [
      { name: "IN+", kind: "power_in", relPos: [-0.45, 0.35, -0.25], voltageV: 7.4 },
      { name: "GND", kind: "ground", relPos: [-0.45, 0.35, 0.25], voltageV: 0 },
      { name: "OUT5V", kind: "power_out", relPos: [0.45, 0.35, -0.25], voltageV: 5, maxCurrentA: 3, isOutput: true },
      { name: "OUTGND", kind: "ground", relPos: [0.45, 0.35, 0.25], voltageV: 0 },
    ],
  },
  l298n: {
    libraryKey: "l298n",
    isElectronic: true,
    category: "driver",
    logicVoltageV: 5,
    supplyVoltageV: 7.4,
    maxCurrentA: 2,
    terminals: [
      { name: "VBAT", kind: "power_in", relPos: [-0.46, 0.35, -0.2], voltageV: 7.4 },
      { name: "GND", kind: "ground", relPos: [-0.46, 0.35, 0], voltageV: 0 },
      { name: "5V_OUT", kind: "power_out", relPos: [-0.46, 0.35, 0.2], voltageV: 5, maxCurrentA: 0.5, isOutput: true },
      { name: "ENA", kind: "pwm", relPos: [-0.25, 0.45, 0.45], voltageV: 5 },
      { name: "IN1", kind: "digital", relPos: [-0.1, 0.45, 0.45], voltageV: 5 },
      { name: "IN2", kind: "digital", relPos: [0.05, 0.45, 0.45], voltageV: 5 },
      { name: "IN3", kind: "digital", relPos: [0.2, 0.45, 0.45], voltageV: 5 },
      { name: "IN4", kind: "digital", relPos: [0.35, 0.45, 0.45], voltageV: 5 },
      { name: "OUT1", kind: "motor_out", relPos: [0.46, 0.35, -0.35], voltageV: 7.4, isOutput: true },
      { name: "OUT2", kind: "motor_out", relPos: [0.46, 0.35, -0.15], voltageV: 7.4, isOutput: true },
      { name: "OUT3", kind: "motor_out", relPos: [0.46, 0.35, 0.15], voltageV: 7.4, isOutput: true },
      { name: "OUT4", kind: "motor_out", relPos: [0.46, 0.35, 0.35], voltageV: 7.4, isOutput: true },
    ],
  },
  tb6612: {
    libraryKey: "tb6612",
    isElectronic: true,
    category: "driver",
    logicVoltageV: 3.3,
    supplyVoltageV: 7.4,
    maxCurrentA: 1.2,
    terminals: [
      { name: "VBAT", kind: "power_in", relPos: [-0.46, 0.35, -0.2], voltageV: 7.4 },
      { name: "GND", kind: "ground", relPos: [-0.46, 0.35, 0], voltageV: 0 },
      { name: "ENA", kind: "pwm", relPos: [-0.25, 0.45, 0.45], voltageV: 3.3 },
      { name: "IN1", kind: "digital", relPos: [-0.1, 0.45, 0.45], voltageV: 3.3 },
      { name: "IN2", kind: "digital", relPos: [0.05, 0.45, 0.45], voltageV: 3.3 },
      { name: "IN3", kind: "digital", relPos: [0.2, 0.45, 0.45], voltageV: 3.3 },
      { name: "IN4", kind: "digital", relPos: [0.35, 0.45, 0.45], voltageV: 3.3 },
      { name: "OUT1", kind: "motor_out", relPos: [0.46, 0.35, -0.35], voltageV: 7.4, isOutput: true },
      { name: "OUT2", kind: "motor_out", relPos: [0.46, 0.35, -0.15], voltageV: 7.4, isOutput: true },
      { name: "OUT3", kind: "motor_out", relPos: [0.46, 0.35, 0.15], voltageV: 7.4, isOutput: true },
      { name: "OUT4", kind: "motor_out", relPos: [0.46, 0.35, 0.35], voltageV: 7.4, isOutput: true },
    ],
  },
  esc_4in1: {
    libraryKey: "esc_4in1",
    isElectronic: true,
    category: "esc",
    supplyVoltageV: 14.8,
    maxCurrentA: 40,
    terminals: [
      { name: "VBAT", kind: "power_in", relPos: [-0.46, 0.4, -0.2], voltageV: 14.8 },
      { name: "GND", kind: "ground", relPos: [-0.46, 0.4, 0.2], voltageV: 0 },
      { name: "SIG", kind: "pwm", relPos: [0, 0.48, 0.45], voltageV: 3.3 },
      { name: "M1", kind: "motor_out", relPos: [0.46, 0.4, -0.36], voltageV: 14.8, isOutput: true },
      { name: "M2", kind: "motor_out", relPos: [0.46, 0.4, -0.12], voltageV: 14.8, isOutput: true },
      { name: "M3", kind: "motor_out", relPos: [0.46, 0.4, 0.12], voltageV: 14.8, isOutput: true },
      { name: "M4", kind: "motor_out", relPos: [0.46, 0.4, 0.36], voltageV: 14.8, isOutput: true },
    ],
  },
  esc_single: {
    libraryKey: "esc_single",
    isElectronic: true,
    category: "esc",
    supplyVoltageV: 11.1,
    maxCurrentA: 30,
    terminals: [
      { name: "VBAT", kind: "power_in", relPos: [-0.46, 0.4, -0.2], voltageV: 11.1 },
      { name: "GND", kind: "ground", relPos: [-0.46, 0.4, 0.2], voltageV: 0 },
      { name: "SIG", kind: "pwm", relPos: [0, 0.48, 0.45], voltageV: 3.3 },
      { name: "M1", kind: "motor_out", relPos: [0.46, 0.4, 0], voltageV: 11.1, isOutput: true },
    ],
  },
  n20_motor: {
    libraryKey: "n20_motor",
    isElectronic: true,
    category: "motor_dc",
    supplyVoltageV: 6,
    maxCurrentA: 0.6,
    terminals: DEFAULT_DC_MOTOR_TERMINALS,
  },
  dc_motor: {
    libraryKey: "dc_motor",
    isElectronic: true,
    category: "motor_dc",
    supplyVoltageV: 6,
    maxCurrentA: 0.8,
    terminals: DEFAULT_DC_MOTOR_TERMINALS,
  },
  motor_brushless: {
    libraryKey: "motor_brushless",
    isElectronic: true,
    category: "motor_brushless",
    supplyVoltageV: 14.8,
    maxCurrentA: 18,
    terminals: DEFAULT_BLDC_TERMINALS,
  },
  sg90_servo: {
    libraryKey: "sg90_servo",
    isElectronic: true,
    category: "servo",
    logicVoltageV: 5,
    supplyVoltageV: 5,
    maxCurrentA: 0.5,
    terminals: [
      { name: "VCC", kind: "power_in", relPos: [-0.45, -0.3, -0.2], voltageV: 5 },
      { name: "GND", kind: "ground", relPos: [-0.45, -0.3, 0], voltageV: 0 },
      { name: "PWM", kind: "pwm", relPos: [-0.45, -0.3, 0.2], voltageV: 5 },
    ],
  },
  hc_sr04: {
    libraryKey: "hc_sr04",
    isElectronic: true,
    category: "sensor",
    logicVoltageV: 5,
    supplyVoltageV: 5,
    terminals: [
      { name: "VCC", kind: "power_in", relPos: [-0.3, -0.45, 0], voltageV: 5 },
      { name: "TRIG", kind: "digital", relPos: [-0.1, -0.45, 0], voltageV: 5 },
      { name: "ECHO", kind: "digital", relPos: [0.1, -0.45, 0], voltageV: 5, isOutput: true },
      { name: "GND", kind: "ground", relPos: [0.3, -0.45, 0], voltageV: 0 },
    ],
  },
  ir_obstacle: {
    libraryKey: "ir_obstacle",
    isElectronic: true,
    category: "sensor",
    logicVoltageV: 5,
    supplyVoltageV: 5,
    terminals: [
      { name: "VCC", kind: "power_in", relPos: [-0.3, 0.35, -0.4], voltageV: 5 },
      { name: "GND", kind: "ground", relPos: [0, 0.35, -0.4], voltageV: 0 },
      { name: "OUT", kind: "digital", relPos: [0.3, 0.35, -0.4], voltageV: 5, isOutput: true },
    ],
  },
  mpu6050: {
    libraryKey: "mpu6050",
    isElectronic: true,
    category: "sensor",
    logicVoltageV: 3.3,
    supplyVoltageV: 3.3,
    terminals: [
      { name: "VCC", kind: "power_in", relPos: [-0.35, 0.45, -0.4], voltageV: 3.3 },
      { name: "GND", kind: "ground", relPos: [-0.12, 0.45, -0.4], voltageV: 0 },
      { name: "SCL", kind: "i2c", relPos: [0.12, 0.45, -0.4], voltageV: 3.3 },
      { name: "SDA", kind: "i2c", relPos: [0.35, 0.45, -0.4], voltageV: 3.3 },
    ],
  },
  receiver: {
    libraryKey: "receiver",
    isElectronic: true,
    category: "receiver",
    logicVoltageV: 3.3,
    supplyVoltageV: 5,
    terminals: [
      { name: "5V", kind: "power_in", relPos: [-0.35, 0.45, 0], voltageV: 5 },
      { name: "GND", kind: "ground", relPos: [0, 0.45, 0], voltageV: 0 },
      { name: "TX", kind: "uart", relPos: [0.35, 0.45, 0], voltageV: 3.3, isOutput: true },
    ],
  },
};

export function getPartElectricalProfile(libraryKey: string, label = "", role = ""): PartElectricalProfile {
  const k = libraryKey.toLowerCase();
  if (PART_ELECTRICAL_PROFILES[k]) return PART_ELECTRICAL_PROFILES[k]!;

  const text = `${k} ${label} ${role}`.toLowerCase();
  if (/servo|mg996|sg90/.test(text)) {
    return { ...PART_ELECTRICAL_PROFILES.sg90_servo!, libraryKey: k };
  }
  if (/brushless|bldc|thruster/.test(text)) {
    return { ...PART_ELECTRICAL_PROFILES.motor_brushless!, libraryKey: k };
  }
  if (/motor|n20|bo_motor|dc_motor|pump/.test(text)) {
    return { ...PART_ELECTRICAL_PROFILES.n20_motor!, libraryKey: k };
  }
  if (/switch|toggle|rocker/.test(text)) {
    return { ...PART_ELECTRICAL_PROFILES.toggle_switch!, libraryKey: k };
  }
  if (/buck|regulator|bec/.test(text)) {
    return { ...PART_ELECTRICAL_PROFILES.buck_converter!, libraryKey: k };
  }
  if (/l298|tb6612|driver/.test(text)) {
    return { ...PART_ELECTRICAL_PROFILES.l298n!, libraryKey: k };
  }
  if (/\besc\b|esc_4in1|esc_single/.test(text)) {
    return { ...PART_ELECTRICAL_PROFILES.esc_single!, libraryKey: k };
  }
  if (/lipo|18650|battery/.test(text)) {
    return {
      ...PART_ELECTRICAL_PROFILES.holder_18650!,
      libraryKey: k,
      isLithium: /lipo|18650|li-?ion/.test(text),
    };
  }
  if (/oled|lcd|display|dht|bme|mq2|rfid|gps|ldr|pir|soil|sensor|camera|radar|buzzer|led/.test(text) || role === "sensor") {
    return {
      libraryKey: k,
      isElectronic: true,
      category: /oled|lcd|display/.test(text) ? "display" : "sensor",
      logicVoltageV: 3.3,
      supplyVoltageV: 5,
      terminals: [
        { name: "VCC", kind: "power_in", relPos: [-0.3, 0.45, 0], voltageV: 5 },
        { name: "GND", kind: "ground", relPos: [0, 0.45, 0], voltageV: 0 },
        { name: "SIG", kind: "digital", relPos: [0.3, 0.45, 0], voltageV: 3.3 },
      ],
    };
  }
  if (/relay/.test(text)) {
    return {
      libraryKey: k,
      isElectronic: true,
      category: "actuator_aux",
      logicVoltageV: 5,
      supplyVoltageV: 5,
      terminals: [
        { name: "VCC", kind: "power_in", relPos: [-0.35, 0.45, 0], voltageV: 5 },
        { name: "GND", kind: "ground", relPos: [0, 0.45, 0], voltageV: 0 },
        { name: "IN", kind: "digital", relPos: [0.35, 0.45, 0], voltageV: 5 },
      ],
    };
  }
  if (/esp32/.test(text)) return { ...PART_ELECTRICAL_PROFILES.esp32_devkit!, libraryKey: k };
  if (/arduino|nano|uno|mcu|controller|pico|flight_controller/.test(text) || role === "controller") {
    return { ...PART_ELECTRICAL_PROFILES.arduino_nano!, libraryKey: k };
  }
  return { libraryKey: k, isElectronic: false, category: "mechanical", terminals: [] };
}

export function getTerminalWorldOffset(
  size: [number, number, number],
  terminal: TerminalDef
): [number, number, number] {
  return [
    size[0] * terminal.relPos[0],
    size[1] * terminal.relPos[1],
    size[2] * terminal.relPos[2],
  ];
}
