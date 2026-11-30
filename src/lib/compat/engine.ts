import type { CompatCheckItem, CompatComponentInput, CompatReport, CompatVerdict } from "./types";

/**
 * Deterministic Compatibility Rule Engine.
 * Never guesses or invents missing specs: missing or unverified electrical data
 * always yields `needs_checking`, never `verified`.
 */
export function evaluateCompatibility(components: CompatComponentInput[]): CompatReport {
  const checks: CompatCheckItem[] = [];

  if (components.length === 0) {
    return {
      overallVerdict: "needs_checking",
      summary: "Add at least two components to run compatibility checks.",
      totalTypicalCurrentMa: 0,
      totalPeakCurrentMa: 0,
      checks: [],
    };
  }

  // 1. Check for missing or unverified electrical profiles
  for (const comp of components) {
    if (!comp.electrical) {
      checks.push({
        id: `missing-${comp.id}`,
        rule: "data_completeness",
        verdict: "needs_checking",
        title: `Missing electrical specs: ${comp.name}`,
        reason: "No electrical profile is stored for this component yet. Check the official datasheet before wiring.",
        suggestedFix: "Verify operating voltage, logic level, and current draw on the datasheet.",
      });
    } else if (comp.electrical.verification_status === "unverified") {
      checks.push({
        id: `unverified-${comp.id}`,
        rule: "spec_verification",
        verdict: "needs_checking",
        title: `Unverified specs: ${comp.name}`,
        reason: "Electrical ratings for this part are marked unverified in the catalogue.",
        suggestedFix: "Confirm ratings with a multimeter or manufacturer datasheet.",
      });
    }
  }

  const withElec = components.filter(
    (c): c is CompatComponentInput & { electrical: NonNullable<CompatComponentInput["electrical"]> } =>
      Boolean(c.electrical)
  );

  const mcus = withElec.filter((c) => c.electrical.component_role === "mcu");
  const motors = withElec.filter((c) => c.electrical.component_role === "motor");
  const drivers = withElec.filter((c) => c.electrical.component_role === "motor_driver");
  const powerSources = withElec.filter(
    (c) =>
      c.electrical.component_role === "battery" || c.electrical.component_role === "power_supply"
  );
  const hasLevelShifter = components.some(
    (c) => c.slug.includes("level-shifter") || c.name.toLowerCase().includes("level shifter")
  );

  // 2. Logic level mismatch check (3.3V MCU vs 5V peripherals)
  for (const mcu of mcus) {
    const mcuLogic = Number(mcu.electrical.logic_level_v ?? 0);
    if (!mcuLogic) continue;

    for (const part of withElec) {
      if (part.id === mcu.id) continue;
      const partLogic = Number(part.electrical.logic_level_v ?? 0);
      if (!partLogic) continue;

      if (mcuLogic === 3.3 && partLogic === 5.0) {
        if (hasLevelShifter) {
          checks.push({
            id: `logic-${mcu.id}-${part.id}`,
            rule: "logic_level",
            verdict: "verified",
            title: `Logic level bridged: ${mcu.name} (3.3V) & ${part.name} (5V)`,
            reason: "A 3.3V <-> 5V logic level shifter is included in your build.",
            numbers: `MCU: 3.3V | Peripheral: 5.0V`,
          });
        } else {
          checks.push({
            id: `logic-${mcu.id}-${part.id}`,
            rule: "logic_level",
            verdict: "incompatible",
            title: `Logic level mismatch: ${mcu.name} (3.3V) & ${part.name} (5V)`,
            reason: `${mcu.name} GPIOs are 3.3V only and not 5V tolerant. Connecting 5V signals directly can damage the pin.`,
            numbers: `MCU logic: 3.3V vs Peripheral logic: 5.0V`,
            suggestedFix: "Add a 4-Channel Bi-Directional Logic Level Shifter (or voltage divider on RX/Echo).",
            fixProductSlug: "4ch-logic-level-shifter",
          });
        }
      }
    }
  }

  // 3. Motor & Motor Driver checks
  if (motors.length > 0 && drivers.length === 0) {
    checks.push({
      id: "missing-motor-driver",
      rule: "motor_driver_required",
      verdict: "incompatible",
      title: "Motor driver required for DC motors",
      reason: "DC motors are inductive loads with high stall currents and must NEVER be driven directly from microcontroller GPIO pins.",
      suggestedFix: "Add an H-bridge motor driver such as L298N (5V) or TB6612FNG (3.3V/5V).",
      fixProductSlug: mcus.some((m) => Number(m.electrical.logic_level_v) === 3.3)
        ? "tb6612fng-motor-driver"
        : "l298n-motor-driver",
    });
  }

  for (const motor of motors) {
    const stallMa = motor.electrical.stall_current_ma ?? motor.electrical.max_current_ma;
    if (!stallMa) continue;

    for (const drv of drivers) {
      const drvMaxMa = drv.electrical.max_current_ma;
      if (!drvMaxMa) continue;
      if (stallMa > drvMaxMa) {
        checks.push({
          id: `motor-current-${motor.id}-${drv.id}`,
          rule: "driver_current_rating",
          verdict: "possible",
          title: `Stall current near/above driver limit: ${motor.name}`,
          reason: `Motor stall current (${stallMa} mA) exceeds continuous rating of ${drv.name} (${drvMaxMa} mA/ch).`,
          numbers: `Motor stall: ${stallMa} mA | Driver continuous: ${drvMaxMa} mA`,
          suggestedFix: "Avoid stalling the motor or upgrade to a higher-current driver.",
        });
      } else {
        checks.push({
          id: `motor-current-${motor.id}-${drv.id}`,
          rule: "driver_current_rating",
          verdict: motor.electrical.verification_status === "verified" ? "verified" : "needs_checking",
          title: `Driver current OK: ${motor.name} with ${drv.name}`,
          reason: `Driver continuous rating (${drvMaxMa} mA) covers motor stall current (${stallMa} mA).`,
          numbers: `Stall: ${stallMa} mA <= Driver: ${drvMaxMa} mA`,
        });
      }
    }
  }

  // 4. Current budget & power supply check
  const totalTypicalCurrentMa = withElec.reduce(
    (sum, c) => sum + (c.electrical.typical_current_ma ?? 0) * c.quantity,
    0
  );
  const totalPeakCurrentMa = withElec.reduce(
    (sum, c) =>
      sum +
      (c.electrical.stall_current_ma ?? c.electrical.max_current_ma ?? c.electrical.typical_current_ma ?? 0) *
        c.quantity,
    0
  );

  const highPowerLoads = withElec.filter(
    (c) =>
      c.electrical.component_role !== "mcu" &&
      (c.electrical.component_role === "motor" ||
        c.electrical.component_role === "actuator" ||
        (c.electrical.max_current_ma ?? 0) >= 500)
  );

  if (highPowerLoads.length > 0 && powerSources.length === 0) {
    checks.push({
      id: "external-power-needed",
      rule: "power_budget",
      verdict: "possible",
      title: "External power supply recommended",
      reason: `High-current loads (${highPowerLoads.map((h) => h.name).join(", ")}) should not be powered from an MCU's onboard 5V/3.3V regulator.`,
      numbers: `Estimated peak draw: ${totalPeakCurrentMa} mA`,
      suggestedFix: "Add a dedicated battery pack or LM2596 5V buck converter.",
      fixProductSlug: "lm2596-buck-converter",
    });
  } else if (powerSources.length > 0) {
    const totalSupplyMa = powerSources.reduce(
      (sum, s) => sum + (s.electrical.supply_max_current_ma ?? 0) * s.quantity,
      0
    );
    if (totalSupplyMa > 0 && totalPeakCurrentMa > totalSupplyMa) {
      checks.push({
        id: "supply-overload",
        rule: "power_budget",
        verdict: "incompatible",
        title: "Power supply current budget exceeded",
        reason: `Total peak current (${totalPeakCurrentMa} mA) exceeds available supply capacity (${totalSupplyMa} mA).`,
        numbers: `Peak: ${totalPeakCurrentMa} mA > Supply: ${totalSupplyMa} mA`,
        suggestedFix: "Use a higher-current battery or parallel buck converter.",
      });
    } else if (totalSupplyMa > 0) {
      checks.push({
        id: "supply-ok",
        rule: "power_budget",
        verdict: "verified",
        title: "Power supply current budget OK",
        reason: `Supply capacity (${totalSupplyMa} mA) covers estimated peak draw (${totalPeakCurrentMa} mA).`,
        numbers: `Peak: ${totalPeakCurrentMa} mA <= Supply: ${totalSupplyMa} mA`,
      });
    }
  }

  // 5. GPIO pin availability
  if (mcus.length > 0) {
    const primaryMcu = mcus[0];
    const availableGpio = primaryMcu.electrical.gpio_count ?? 0;
    const requiredPins = withElec
      .filter((c) => c.id !== primaryMcu.id)
      .reduce((sum, c) => sum + (c.electrical.pins_required ?? 0) * c.quantity, 0);

    if (availableGpio > 0 && requiredPins > 0) {
      if (requiredPins > availableGpio) {
        checks.push({
          id: "gpio-exceeded",
          rule: "gpio_budget",
          verdict: "incompatible",
          title: "Insufficient GPIO pins on microcontroller",
          reason: `Selected peripherals require ~${requiredPins} pins, exceeding ${primaryMcu.name}'s ${availableGpio} GPIOs.`,
          numbers: `Required: ${requiredPins} > Available: ${availableGpio}`,
        });
      } else {
        checks.push({
          id: "gpio-ok",
          rule: "gpio_budget",
          verdict: "verified",
          title: "GPIO pin count sufficient",
          reason: `${primaryMcu.name} has ${availableGpio} GPIOs for ~${requiredPins} required peripheral pins.`,
          numbers: `Required: ${requiredPins} <= Available: ${availableGpio}`,
        });
      }
    }
  }

  // 6. I2C address conflict check
  const i2cSeen = new Map<string, string[]>();
  for (const comp of withElec) {
    if (comp.electrical.i2c_addresses.length === 1) {
      const addr = comp.electrical.i2c_addresses[0];
      const list = i2cSeen.get(addr) ?? [];
      list.push(comp.name);
      i2cSeen.set(addr, list);
    }
  }
  for (const [addr, names] of i2cSeen.entries()) {
    if (names.length > 1) {
      checks.push({
        id: `i2c-conflict-${addr}`,
        rule: "i2c_address",
        verdict: "possible",
        title: `Potential I2C address conflict (${addr})`,
        reason: `Multiple devices (${names.join(", ")}) default to I2C address ${addr}.`,
        suggestedFix: "Change AD0/SDO address jumper on one module or use an I2C multiplexer.",
      });
    }
  }

  // 7. LiPo safety check
  const hasLipo = components.some((c) => c.slug.includes("lipo") || c.name.toLowerCase().includes("lipo"));
  if (hasLipo) {
    checks.push({
      id: "lipo-safety",
      rule: "battery_safety",
      verdict: "possible",
      title: "LiPo battery safety reminder",
      reason: "LiPo packs require a dedicated balance charger and low-voltage cutoff (never discharge below 3.3V/cell).",
      suggestedFix: "Always use an XT60 power switch and voltage monitor.",
    });
  }

  // Compute overall verdict
  let overallVerdict: CompatVerdict = "verified";
  if (checks.some((c) => c.verdict === "incompatible")) {
    overallVerdict = "incompatible";
  } else if (checks.some((c) => c.verdict === "needs_checking")) {
    overallVerdict = "needs_checking";
  } else if (checks.some((c) => c.verdict === "possible")) {
    overallVerdict = "possible";
  } else if (checks.length === 0) {
    overallVerdict = "needs_checking";
  }

  const summaryMap: Record<CompatVerdict, string> = {
    verified: "All deterministic electrical, logic-level, and pin checks passed.",
    possible: "Components can work together, but require attention to power or configuration notes.",
    needs_checking: "Some electrical specifications are missing or unverified. Verify datasheets before powering.",
    incompatible: "Critical electrical or logic-level conflict detected. Review fixes below before wiring.",
  };

  return {
    overallVerdict,
    summary: summaryMap[overallVerdict],
    totalTypicalCurrentMa,
    totalPeakCurrentMa,
    checks,
  };
}
