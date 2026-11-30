import { describe, it, expect } from "vitest";
import { evaluateCompatibility } from "@/lib/compat/engine";
import type { CompatComponentInput } from "@/lib/compat/types";

const esp32: CompatComponentInput = {
  id: "esp32",
  slug: "esp32-devkit-v1",
  name: "ESP32 DevKit V1",
  quantity: 1,
  electrical: {
    product_id: "esp32",
    component_role: "mcu",
    operating_voltage_min: 4.75,
    operating_voltage_max: 5.25,
    logic_level_v: 3.3,
    max_current_ma: 500,
    typical_current_ma: 160,
    stall_current_ma: null,
    supply_max_current_ma: 500,
    interfaces: ["GPIO", "I2C", "SPI", "UART", "PWM"],
    pins_required: 0,
    gpio_count: 22,
    i2c_addresses: [],
    requires_flyback_diode: false,
    notes: null,
    verification_status: "verified",
    source_url: null,
  },
};

const hcsr04: CompatComponentInput = {
  id: "hcsr04",
  slug: "hc-sr04-ultrasonic-sensor",
  name: "HC-SR04 Ultrasonic Sensor",
  quantity: 1,
  electrical: {
    product_id: "hcsr04",
    component_role: "sensor",
    operating_voltage_min: 4.5,
    operating_voltage_max: 5.5,
    logic_level_v: 5.0,
    max_current_ma: 15,
    typical_current_ma: 15,
    stall_current_ma: null,
    supply_max_current_ma: null,
    interfaces: ["GPIO"],
    pins_required: 2,
    gpio_count: null,
    i2c_addresses: [],
    requires_flyback_diode: false,
    notes: null,
    verification_status: "verified",
    source_url: null,
  },
};

const levelShifter: CompatComponentInput = {
  id: "lvl",
  slug: "4ch-logic-level-shifter",
  name: "4-Channel Logic Level Shifter",
  quantity: 1,
  electrical: {
    product_id: "lvl",
    component_role: "passive",
    operating_voltage_min: 1.8,
    operating_voltage_max: 5.5,
    logic_level_v: 3.3,
    max_current_ma: 50,
    typical_current_ma: 1,
    stall_current_ma: null,
    supply_max_current_ma: null,
    interfaces: ["I2C", "GPIO"],
    pins_required: 0,
    gpio_count: null,
    i2c_addresses: [],
    requires_flyback_diode: false,
    notes: null,
    verification_status: "verified",
    source_url: null,
  },
};

const boMotor: CompatComponentInput = {
  id: "motor",
  slug: "bo-geared-motor-150rpm",
  name: "BO Geared Motor",
  quantity: 2,
  electrical: {
    product_id: "motor",
    component_role: "motor",
    operating_voltage_min: 3.0,
    operating_voltage_max: 12.0,
    logic_level_v: null,
    max_current_ma: 250,
    typical_current_ma: 150,
    stall_current_ma: 800,
    supply_max_current_ma: null,
    interfaces: ["MOTOR_DC"],
    pins_required: 0,
    gpio_count: null,
    i2c_addresses: [],
    requires_flyback_diode: true,
    notes: null,
    verification_status: "verified",
    source_url: null,
  },
};

describe("Compatibility Rule Engine", () => {
  it("flags 3.3V ESP32 + 5V HC-SR04 as incompatible without a level shifter", () => {
    const report = evaluateCompatibility([esp32, hcsr04]);
    expect(report.overallVerdict).toBe("incompatible");
    expect(report.checks.some((c) => c.rule === "logic_level" && c.verdict === "incompatible")).toBe(
      true
    );
  });

  it("verifies 3.3V ESP32 + 5V HC-SR04 when a logic level shifter is included", () => {
    const report = evaluateCompatibility([esp32, hcsr04, levelShifter]);
    expect(report.overallVerdict).toBe("verified");
    expect(report.checks.some((c) => c.rule === "logic_level" && c.verdict === "verified")).toBe(
      true
    );
  });

  it("flags DC motors without a motor driver as incompatible", () => {
    const report = evaluateCompatibility([esp32, boMotor]);
    expect(report.overallVerdict).toBe("incompatible");
    expect(report.checks.some((c) => c.rule === "motor_driver_required")).toBe(true);
  });

  it("never returns verified when electrical specs are missing", () => {
    const unknownPart: CompatComponentInput = {
      id: "unk",
      slug: "unknown-sensor",
      name: "Unknown Sensor",
      quantity: 1,
      electrical: null,
    };
    const report = evaluateCompatibility([esp32, unknownPart]);
    expect(report.overallVerdict).toBe("needs_checking");
  });
});
