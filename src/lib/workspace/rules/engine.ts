import type {
  DesignCheckBomPart,
  DesignCheckConnection,
  DesignCheckReport,
  DesignCheckResult,
} from "./types";

const POWER_PIN_RE = /^(vcc|5v|3v3|3\.3v|vin|vm|12v|vbat|hv|lv|\+)$/i;
const GND_PIN_RE = /^(gnd|ground|0v|-)$/i;
const I2C_PIN_RE = /^(sda|scl)$/i;

function isPowerPin(pin: string): boolean {
  return POWER_PIN_RE.test(pin.trim());
}

function isGndPin(pin: string): boolean {
  return GND_PIN_RE.test(pin.trim());
}

function findPart(parts: DesignCheckBomPart[], nameOrId: string): DesignCheckBomPart | undefined {
  const norm = nameOrId.trim().toLowerCase();
  return parts.find(
    (p) => p.id.toLowerCase() === norm || p.name.trim().toLowerCase() === norm
  );
}

/**
 * Pure deterministic Design Checks rules engine.
 * AI never decides pass/warn/fail — every verdict comes from verified data & physics.
 */
export function runDesignChecks(
  bomParts: DesignCheckBomPart[],
  connections: DesignCheckConnection[]
): DesignCheckReport {
  const results: DesignCheckResult[] = [];

  // 1. Unverified or missing pin data — NEVER silently pass
  let notVerifiedCount = 0;
  for (const part of bomParts) {
    if (!part.pinData || !part.pinData.verified) {
      notVerifiedCount++;
      results.push({
        id: `unverified-${part.id}`,
        rule: "unverified_pin_data",
        status: "warn",
        notVerified: true,
        title: `Not verified, check the datasheet: ${part.name}`,
        explanation:
          "Verified pinout and electrical limits are not in the pin database for this part. Always confirm voltage, current, and pin functions on the official datasheet.",
        partsInvolved: [{ part: part.name }],
        suggestedFix: "Verify datasheet ratings or add verified pin data in Admin -> Pin Database.",
      });
    }
  }

  // 2. Pin conflicts & reserved pins on connections
  const pinUsage = new Map<string, { part: string; pin: string; count: number }>();
  for (const conn of connections) {
    const endpoints: { partName: string; pin: string; isSource: boolean }[] = [
      { partName: conn.fromPart, pin: conn.fromPin, isSource: true },
      { partName: conn.toPart, pin: conn.toPin, isSource: false },
    ];

    for (const ep of endpoints) {
      if (isPowerPin(ep.pin) || isGndPin(ep.pin) || I2C_PIN_RE.test(ep.pin.trim())) continue;
      const key = `${ep.partName.trim().toLowerCase()}::${ep.pin.trim().toUpperCase()}`;
      const existing = pinUsage.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        pinUsage.set(key, { part: ep.partName, pin: ep.pin, count: 1 });
      }

      const bomPart = findPart(bomParts, ep.partName);
      const pinSpec = bomPart?.pinData?.pins.find(
        (p) => p.name.toUpperCase() === ep.pin.trim().toUpperCase()
      );
      if (pinSpec?.role === "reserved") {
        results.push({
          id: `reserved-${conn.id}-${ep.partName}-${ep.pin}`,
          rule: "reserved_pin",
          status: "fail",
          title: `Reserved pin used: ${ep.partName} (${ep.pin})`,
          explanation: `${ep.pin} on ${ep.partName} is reserved for internal functions (such as flash memory or boot strapping) and using it can prevent the board from booting or cause crashes.`,
          partsInvolved: [{ part: ep.partName, pin: ep.pin }],
          suggestedFix: "Move this signal to an available general-purpose GPIO pin.",
        });
      }
      if (pinSpec?.role === "input_only" && ep.isSource && conn.role !== "signal") {
        results.push({
          id: `input-only-${conn.id}-${ep.partName}-${ep.pin}`,
          rule: "reserved_pin",
          status: "warn",
          title: `Input-only pin check: ${ep.partName} (${ep.pin})`,
          explanation: `${ep.pin} on ${ep.partName} is input-only and cannot drive outputs or internal pull-ups.`,
          partsInvolved: [{ part: ep.partName, pin: ep.pin }],
          suggestedFix: "Ensure this pin is only reading an input signal, or use a bidirectional GPIO.",
        });
      }
    }
  }

  for (const [key, usage] of pinUsage) {
    if (usage.count > 1) {
      results.push({
        id: `conflict-${key}`,
        rule: "pin_conflict",
        status: "fail",
        title: `Pin conflict on ${usage.part} (${usage.pin})`,
        explanation: `${usage.pin} on ${usage.part} is wired to ${usage.count} different connections. Sharing a non-bus signal pin causes signal contention or short circuits.`,
        partsInvolved: [{ part: usage.part, pin: usage.pin }],
        suggestedFix: "Assign each signal to a separate pin unless using a shared bus like I2C.",
      });
    }
  }

  // 3. Logic-level mismatch (5V <-> 3.3V) & Motor on GPIO
  const hasLevelShifter = bomParts.some(
    (p) =>
      p.name.toLowerCase().includes("level shifter") ||
      (p.sku ?? "").toLowerCase().includes("level-shifter")
  );

  for (const conn of connections) {
    if (conn.role === "power" || conn.role === "ground") continue;
    const fromP = findPart(bomParts, conn.fromPart);
    const toP = findPart(bomParts, conn.toPart);
    if (!fromP?.pinData || !toP?.pinData) continue;

    const fromLogic = fromP.pinData.logicLevelV;
    const toLogic = toP.pinData.logicLevelV;

    if (fromLogic === 5 && toLogic === 3.3) {
      results.push({
        id: `logic-5v-3v3-${conn.id}`,
        rule: "logic_level_mismatch",
        status: hasLevelShifter ? "pass" : "fail",
        title: hasLevelShifter
          ? `Logic level shifted: ${fromP.name} (5V) -> ${toP.name} (3.3V)`
          : `Logic-level mismatch: 5V (${fromP.name}) into 3.3V (${toP.name})`,
        explanation: hasLevelShifter
          ? "A logic level shifter is present in your BOM to safely translate 5V signals down to 3.3V."
          : `Sending a 5V signal from ${fromP.name} (${conn.fromPin}) directly into a 3.3V pin on ${toP.name} (${conn.toPin}) exceeds the 3.3V input tolerance and can damage the silicon.`,
        partsInvolved: [
          { part: fromP.name, pin: conn.fromPin },
          { part: toP.name, pin: conn.toPin },
        ],
        suggestedFix: hasLevelShifter
          ? undefined
          : "Add a bidirectional logic level shifter or a resistive voltage divider (e.g. 1k / 2k) on the 5V-to-3.3V line.",
      });
    } else if (fromLogic === 3.3 && toLogic === 5 && !hasLevelShifter) {
      results.push({
        id: `logic-3v3-5v-${conn.id}`,
        rule: "logic_level_mismatch",
        status: "warn",
        title: `3.3V signal driving 5V input: ${fromP.name} -> ${toP.name}`,
        explanation: `A 3.3V output from ${fromP.name} (${conn.fromPin}) into a 5V input on ${toP.name} (${conn.toPin}) may fall below the 5V CMOS high threshold (typically ~3.5V).`,
        partsInvolved: [
          { part: fromP.name, pin: conn.fromPin },
          { part: toP.name, pin: conn.toPin },
        ],
        suggestedFix: "Use a logic level shifter if the 5V device does not recognize 3.3V HIGH.",
      });
    }

    // Motor / high-current load directly on MCU GPIO
    const fromRole = fromP.pinData.componentRole;
    const toRole = toP.pinData.componentRole;
    const mcuSide = fromRole === "mcu" ? fromP : toRole === "mcu" ? toP : null;
    const loadSide =
      fromRole === "motor" || fromRole === "actuator"
        ? fromP
        : toRole === "motor" || toRole === "actuator"
          ? toP
          : null;

    if (mcuSide && loadSide && (loadSide.pinData?.maxCurrentMa ?? 0) > 40) {
      const mcuPin = mcuSide === fromP ? conn.fromPin : conn.toPin;
      results.push({
        id: `motor-gpio-${conn.id}`,
        rule: "motor_on_gpio",
        status: "fail",
        title: `High-current load on MCU pin: ${loadSide.name} -> ${mcuSide.name} (${mcuPin})`,
        explanation: `${loadSide.name} can draw ${loadSide.pinData?.maxCurrentMa} mA, far above a microcontroller GPIO limit (~20–40 mA), and inductive loads generate voltage spikes.`,
        partsInvolved: [
          { part: mcuSide.name, pin: mcuPin },
          { part: loadSide.name },
        ],
        suggestedFix: "Drive the motor/actuator through a motor driver, MOSFET, or relay with a flyback diode.",
      });
    }
  }

  // 4. Missing common ground & missing power connections
  if (connections.length > 0) {
    const connectedParts = new Set<string>();
    const hasGnd = new Set<string>();
    const hasPwr = new Set<string>();

    for (const c of connections) {
      const f = c.fromPart.trim();
      const t = c.toPart.trim();
      connectedParts.add(f);
      connectedParts.add(t);

      if (c.role === "ground" || isGndPin(c.fromPin) || isGndPin(c.toPin)) {
        hasGnd.add(f);
        hasGnd.add(t);
      }
      if (c.role === "power" || isPowerPin(c.fromPin) || isPowerPin(c.toPin)) {
        hasPwr.add(f);
        hasPwr.add(t);
      }
    }

    for (const partName of connectedParts) {
      if (!hasGnd.has(partName)) {
        results.push({
          id: `missing-gnd-${partName}`,
          rule: "missing_ground",
          status: "fail",
          title: `Missing common ground: ${partName}`,
          explanation: `${partName} has signal or power connections but no GND connection. Without a common ground reference, signals float and power cannot complete a circuit.`,
          partsInvolved: [{ part: partName, pin: "GND" }],
          suggestedFix: `Connect ${partName} GND to the system common ground rail.`,
        });
      }
      if (!hasPwr.has(partName)) {
        results.push({
          id: `missing-pwr-${partName}`,
          rule: "missing_power",
          status: "warn",
          title: `No power connection found: ${partName}`,
          explanation: `${partName} is in the wiring list without a power rail connection (VCC/5V/3V3/VIN).`,
          partsInvolved: [{ part: partName }],
          suggestedFix: `Verify how ${partName} is powered (rail or external supply).`,
        });
      }
    }
  }

  // 5. Current & Power Budget + Voltage Rating + Battery Runtime + Thermal Dissipation
  let totalTypicalMa = 0;
  let totalMaxMa = 0;
  let supplyMaxMa: number | null = null;
  let supplyName = "";
  let batteryMah: number | null = null;
  let batteryName = "";

  for (const part of bomParts) {
    const pd = part.pinData;
    if (!pd) continue;
    const isSupply = pd.componentRole === "power_supply" || pd.componentRole === "battery";
    if (isSupply) {
      if (pd.supplyMaxCurrentMa != null) {
        supplyMaxMa = (supplyMaxMa ?? 0) + pd.supplyMaxCurrentMa * part.qty;
        supplyName = supplyName ? `${supplyName} + ${part.name}` : part.name;
      }
      if (pd.componentRole === "battery" && pd.batteryCapacityMah != null) {
        batteryMah = (batteryMah ?? 0) + pd.batteryCapacityMah * part.qty;
        batteryName = part.name;
      }
    } else {
      totalTypicalMa += (pd.typicalCurrentMa ?? 0) * part.qty;
      totalMaxMa += (pd.maxCurrentMa ?? pd.typicalCurrentMa ?? 0) * part.qty;
    }
  }

  if (supplyMaxMa !== null && totalMaxMa > 0) {
    if (totalMaxMa > supplyMaxMa) {
      results.push({
        id: "current-budget-over",
        rule: "current_budget",
        status: "fail",
        title: `Over-current: load (${totalMaxMa} mA) exceeds supply (${supplyMaxMa} mA)`,
        explanation: `Peak BOM current draw (${totalMaxMa} mA) exceeds ${supplyName}'s rated output (${supplyMaxMa} mA), which can cause brownouts, resets, or overheating.`,
        partsInvolved: [{ part: supplyName }],
        numbers: `Peak ${totalMaxMa} mA vs Supply ${supplyMaxMa} mA`,
        suggestedFix: "Use a higher-current supply or split high-power loads onto a dedicated rail.",
      });
    } else if (totalMaxMa > supplyMaxMa * 0.8) {
      results.push({
        id: "current-budget-tight",
        rule: "current_budget",
        status: "warn",
        title: `Tight current margin: ${totalMaxMa} mA / ${supplyMaxMa} mA`,
        explanation: `Peak load uses ${Math.round((totalMaxMa / supplyMaxMa) * 100)}% of ${supplyName}'s rating, leaving less than 20% safety headroom.`,
        partsInvolved: [{ part: supplyName }],
        numbers: `Peak ${totalMaxMa} mA vs Supply ${supplyMaxMa} mA`,
        suggestedFix: "Consider a supply with at least 20% extra current margin.",
      });
    } else {
      results.push({
        id: "current-budget-ok",
        rule: "current_budget",
        status: "pass",
        title: `Power budget within supply rating`,
        explanation: `Peak BOM draw (${totalMaxMa} mA) is within ${supplyName}'s ${supplyMaxMa} mA limit with >20% margin.`,
        partsInvolved: [{ part: supplyName }],
        numbers: `Peak ${totalMaxMa} mA / ${supplyMaxMa} mA`,
      });
    }
  }

  // Voltage rating checks on power connections with railVoltageV
  for (const conn of connections) {
    if (conn.railVoltageV == null) continue;
    const target = findPart(bomParts, conn.toPart);
    const pd = target?.pinData;
    if (!pd || pd.operatingVoltageMinV == null || pd.operatingVoltageMaxV == null) continue;
    if (conn.railVoltageV > pd.operatingVoltageMaxV || conn.railVoltageV < pd.operatingVoltageMinV) {
      results.push({
        id: `voltage-range-${conn.id}`,
        rule: "voltage_rating",
        status: "fail",
        title: `Voltage out of range: ${conn.railVoltageV}V on ${target!.name}`,
        explanation: `${target!.name} is rated for ${pd.operatingVoltageMinV}V–${pd.operatingVoltageMaxV}V, but receives ${conn.railVoltageV}V on ${conn.toPin}.`,
        partsInvolved: [{ part: target!.name, pin: conn.toPin }],
        suggestedFix: "Regulate the supply rail to match the part's rated voltage window.",
      });
    }
  }

  // Battery runtime estimate
  let estimatedRuntimeHours: number | null = null;
  if (batteryMah !== null && totalTypicalMa > 0) {
    const usableMah = batteryMah * 0.8;
    estimatedRuntimeHours = Number((usableMah / totalTypicalMa).toFixed(2));
    results.push({
      id: "battery-runtime-estimate",
      rule: "battery_runtime",
      status: "pass",
      title: `Estimated battery runtime: ~${estimatedRuntimeHours} h`,
      explanation: `Using ${batteryName} (${batteryMah} mAh) at ${totalTypicalMa} mA typical draw gives an estimated runtime of ~${estimatedRuntimeHours} hours.`,
      partsInvolved: [{ part: batteryName }],
      numbers: `${batteryMah} mAh / ${totalTypicalMa} mA`,
      assumptions:
        "Estimate assumes 80% usable capacity and steady typical current; motor stalls, Wi-Fi bursts, and cold temperatures reduce actual runtime.",
    });
  }

  // Heat flag for linear regulators / motor drivers: P = (Vin - Vout) * I
  for (const part of bomParts) {
    const pd = part.pinData;
    if (!pd || !pd.isRegulatorOrDriver) continue;
    const vin = pd.operatingVoltageMaxV;
    const vout = pd.outputVoltageV ?? null;
    if (vin == null || vout == null || vin <= vout) continue;
    const loadMa = Math.max(totalMaxMa, pd.typicalCurrentMa ?? 0);
    if (loadMa <= 0) continue;
    const dissipationW = ((vin - vout) * loadMa) / 1000;
    if (dissipationW >= 1.5) {
      results.push({
        id: `heat-${part.id}`,
        rule: "thermal_dissipation",
        status: "fail",
        title: `High heat dissipation on ${part.name}: ${dissipationW.toFixed(2)} W`,
        explanation: `At Vin=${vin}V, Vout=${vout}V, and ${loadMa} mA, ${part.name} dissipates ${dissipationW.toFixed(2)} W as heat ((Vin - Vout) * I), risking thermal shutdown.`,
        partsInvolved: [{ part: part.name }],
        numbers: `${dissipationW.toFixed(2)} W`,
        suggestedFix: "Lower Vin, add a heatsink, or switch to a buck converter.",
      });
    } else if (dissipationW >= 0.8) {
      results.push({
        id: `heat-${part.id}`,
        rule: "thermal_dissipation",
        status: "warn",
        title: `Moderate heat on ${part.name}: ${dissipationW.toFixed(2)} W`,
        explanation: `${part.name} will dissipate ~${dissipationW.toFixed(2)} W ((Vin - Vout) * I) under peak load and may run warm without airflow.`,
        partsInvolved: [{ part: part.name }],
        numbers: `${dissipationW.toFixed(2)} W`,
        suggestedFix: "Ensure adequate ventilation or a small heatsink.",
      });
    }
  }

  return {
    results,
    counts: {
      pass: results.filter((r) => r.status === "pass").length,
      warn: results.filter((r) => r.status === "warn").length,
      fail: results.filter((r) => r.status === "fail").length,
      notVerified: notVerifiedCount,
    },
    totals: {
      typicalCurrentMa: totalTypicalMa,
      maxCurrentMa: totalMaxMa,
      supplyMaxCurrentMa: supplyMaxMa,
      estimatedRuntimeHours,
    },
  };
}
