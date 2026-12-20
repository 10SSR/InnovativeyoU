import { describe, expect, it } from "vitest";
import {
  computeNextBestStep,
  computeProjectHealth,
  computeUpcoming,
  getGreeting,
} from "@/lib/workspace/health";
import type { Product, ProductElectrical, Project } from "@/types/domain";

function makeElectrical(overrides: Partial<ProductElectrical> = {}): ProductElectrical {
  return {
    product_id: "prod-1",
    component_role: "mcu",
    operating_voltage_min: 5,
    operating_voltage_max: 5,
    logic_level_v: 5,
    max_current_ma: 200,
    typical_current_ma: 80,
    stall_current_ma: null,
    supply_max_current_ma: null,
    interfaces: [],
    pins_required: 0,
    gpio_count: null,
    i2c_addresses: [],
    requires_flyback_diode: false,
    notes: null,
    verification_status: "verified",
    source_url: null,
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "proj-1",
    user_id: "user-1",
    name: "Line Follower",
    description: null,
    category: "robotics",
    status: "planning",
    budget_paise: 150000,
    checklist: [
      { id: "c1", label: "Define requirements", done: true },
      { id: "c2", label: "Check compatibility", done: false },
      { id: "c3", label: "Bench test", done: false },
    ],
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-20T00:00:00Z",
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: "prod-1",
    sku: "IYU-001",
    name: "Uno R3",
    slug: "uno-r3",
    brand: "IU",
    short_description: "MCU",
    description: "MCU",
    category_id: "mcu",
    price_paise: 24000,
    mrp_paise: 25000,
    gst_rate: 0.18,
    stock_qty: 5,
    is_active: true,
    availability: "in_stock",
    tags: [],
    applications: [],
    product_electrical: makeElectrical(),
    ...overrides,
  };
}

describe("Workspace Command Deck Health & Rules", () => {
  it("returns null health when there is no active project", () => {
    expect(computeProjectHealth(null, [])).toBeNull();
  });

  it("computes real plan, parts, and design check counts from database records", () => {
    const project = makeProject();
    const mcu = makeProduct({
      id: "p1",
      name: "ESP32",
      slug: "esp32",
      product_electrical: makeElectrical({
        product_id: "p1",
        component_role: "mcu",
        operating_voltage_min: 3.3,
        operating_voltage_max: 3.3,
        logic_level_v: 3.3,
        verification_status: "verified",
      }),
    });
    const sensor5v = makeProduct({
      id: "p2",
      name: "HC-SR04",
      slug: "hc-sr04",
      availability: "out_of_stock",
      stock_qty: 0,
      product_electrical: makeElectrical({
        product_id: "p2",
        component_role: "sensor",
        operating_voltage_min: 5,
        operating_voltage_max: 5,
        logic_level_v: 5,
        verification_status: "verified",
      }),
    });

    const health = computeProjectHealth(project, [
      { id: "b1", quantity: 1, product: mcu },
      { id: "b2", quantity: 1, product: sensor5v },
    ]);

    expect(health).not.toBeNull();
    expect(health!.plan).toEqual({ done: 1, total: 3 });
    expect(health!.parts).toEqual({ inStock: 1, total: 2 });
    expect(health!.designChecks.total).toBeGreaterThan(0);
    expect(health!.designChecks.failed).toBeGreaterThan(0);
    expect(health!.tests).toEqual({ passed: 0, total: 0 });
  });

  it("extracts upcoming due dates and next unfinished checklist steps", () => {
    const p1 = makeProject({ dueDate: "2026-12-30" } as Project & { dueDate: string });
    const upcoming = computeUpcoming([p1]);
    expect(upcoming.some((u) => u.kind === "due_date" && u.label.includes("2026-12-30"))).toBe(true);
    expect(upcoming.some((u) => u.kind === "next_step" && u.label === "Check compatibility")).toBe(true);
    expect(computeUpcoming([])).toEqual([]);
  });

  it("computes rule-based next best step without inventing data", () => {
    expect(computeNextBestStep(null, null)).toContain("Start a new project");

    const p = makeProject();
    const emptyBomHealth = computeProjectHealth(p, []);
    expect(computeNextBestStep(p, emptyBomHealth)).toContain("BOM has no parts yet");
  });

  it("formats time-of-day greeting with real first name", () => {
    expect(getGreeting(9, "Aarav")).toBe("Good morning, Aarav.");
    expect(getGreeting(14, "Aarav")).toBe("Good afternoon, Aarav.");
    expect(getGreeting(20, "Aarav")).toBe("Good evening, Aarav.");
    expect(getGreeting(20, "")).toBe("Good evening, Builder.");
  });
});
