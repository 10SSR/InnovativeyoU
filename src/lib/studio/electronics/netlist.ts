import type { DesignSpec, SpecPart } from "../spec-schema";
import { getPartElectricalProfile } from "./terminals";

export type WireSignalType = "power" | "ground" | "pwm" | "digital" | "i2c" | "uart" | "motor" | "signal" | "analog";

export interface NetlistWire {
  id: string;
  fromPartId: string;
  fromTerminal: string;
  toPartId: string;
  toTerminal: string;
  signalType: WireSignalType;
  voltageV: number;
  colorHex: string;
  label: string;
}

export interface NetlistCheckIssue {
  id: string;
  severity: "block" | "warn";
  message: string;
  partId?: string;
}

export interface CheckedNetlist {
  wires: NetlistWire[];
  issues: NetlistCheckIssue[];
  ok: boolean;
  safetyNotes: string[];
  electronicPartIds: string[];
  pinMap: Record<string, string>;
}

const SIGNAL_COLORS: Record<WireSignalType, string> = {
  power: "#ef4444",   // red = power
  ground: "#475569",  // charcoal/slate = ground (visible against true-black background)
  pwm: "#f59e0b",     // amber
  digital: "#38bdf8", // sky blue
  i2c: "#a855f7",     // purple
  uart: "#22c55e",    // green
  motor: "#fb923c",   // orange
  signal: "#eab308",  // yellow
  analog: "#2dd4bf",  // teal
};

export function recommendControllerForBuild(opts: {
  needsWifiOrBle?: boolean;
  isDrone?: boolean;
  pinCount?: number;
}): "flight_controller_board" | "esp32_devkit" | "arduino_nano" | "arduino_uno" {
  if (opts.isDrone) return "flight_controller_board";
  if (opts.needsWifiOrBle) return "esp32_devkit";
  if ((opts.pinCount ?? 0) > 10) return "arduino_uno";
  return "arduino_nano";
}

function shortPartName(part: SpecPart): string {
  return part.label
    .replace(/\s*\(.*?\)/g, "")
    .replace(/Arduino\s+/i, "")
    .replace(/Controller/i, "")
    .replace(/Motor\s+Driver/i, "Driver")
    .trim()
    .slice(0, 14);
}

/**
 * Generates a deterministic, rule-checked terminal-to-terminal netlist from a DesignSpec.
 * Never invents pins freely: assigns real pins sequentially from the chosen controller profile.
 */
export function buildCheckedNetlist(spec: DesignSpec): CheckedNetlist {
  const wires: NetlistWire[] = [];
  const issues: NetlistCheckIssue[] = [];
  const safetyNotes: string[] = [];
  const pinMap: Record<string, string> = {};

  const eParts = spec.parts.map((part) => ({
    part,
    profile: getPartElectricalProfile(part.libraryKey, part.label, part.role),
  })).filter((e) => e.profile.isElectronic);

  const electronicPartIds = eParts.map((e) => e.part.id);
  const byCat = (cat: string) => eParts.filter((e) => e.profile.category === cat);

  const controllerEntry = byCat("controller")[0] ?? null;
  const batteryEntry = byCat("power")[0] ?? null;
  const switchEntry = byCat("switch")[0] ?? null;
  const regulatorEntry = byCat("regulator")[0] ?? null;
  const driverEntry = byCat("driver")[0] ?? null;
  const escEntry = byCat("esc")[0] ?? null;
  const dcMotors = byCat("motor_dc");
  const bldcMotors = byCat("motor_brushless");
  const servos = byCat("servo");
  const sensors = [...byCat("sensor"), ...byCat("display"), ...byCat("actuator_aux")];
  const receivers = byCat("receiver");

  const addWire = (
    fromPart: SpecPart,
    fromTerminal: string,
    toPart: SpecPart,
    toTerminal: string,
    signalType: WireSignalType,
    voltageV: number
  ) => {
    const id = `w_${wires.length + 1}_${fromPart.id}_${fromTerminal}`;
    wires.push({
      id,
      fromPartId: fromPart.id,
      fromTerminal,
      toPartId: toPart.id,
      toTerminal,
      signalType,
      voltageV,
      colorHex: SIGNAL_COLORS[signalType],
      label: `${shortPartName(fromPart)} ${fromTerminal} → ${shortPartName(toPart)} ${toTerminal}`,
    });
  };

  // Lithium battery safety notes
  if (batteryEntry?.profile.isLithium) {
    safetyNotes.push("Lithium battery safety: never short-circuit terminals, charge only with a balanced LiPo/Li-ion charger, and store away from heat.");
    safetyNotes.push("Add an inline fuse or power switch before connecting the battery to the driver/ESC.");
  }

  // Power rail & ground rail routing
  const powerSrc = switchEntry?.part ?? batteryEntry?.part ?? null;
  const powerSrcTerm = switchEntry ? "OUT" : "BAT+";
  const gndRef = batteryEntry?.part ?? controllerEntry?.part ?? null;
  const gndRefTerm = batteryEntry ? "BAT-" : "GND";
  const railV = batteryEntry?.profile.supplyVoltageV ?? 5;

  if (batteryEntry && switchEntry) {
    addWire(batteryEntry.part, "BAT+", switchEntry.part, "IN", "power", railV);
  }
  if (powerSrc && regulatorEntry) {
    addWire(powerSrc, powerSrcTerm, regulatorEntry.part, "IN+", "power", railV);
    if (gndRef) addWire(gndRef, gndRefTerm, regulatorEntry.part, "GND", "ground", 0);
  }

  const logic5vSrc =
    regulatorEntry ? { part: regulatorEntry.part, term: "OUT5V", v: 5 }
    : driverEntry && driverEntry.profile.terminals.some((t) => t.name === "5V_OUT")
      ? { part: driverEntry.part, term: "5V_OUT", v: 5 }
      : controllerEntry && controllerEntry.profile.terminals.some((t) => t.name === "5V")
        ? { part: controllerEntry.part, term: "5V", v: 5 }
        : powerSrc
          ? { part: powerSrc, term: powerSrcTerm, v: railV }
          : null;

  // Power controller
  if (controllerEntry) {
    const c = controllerEntry;
    if (c.profile.category === "controller" && c.profile.libraryKey === "flight_controller_board") {
      if (escEntry && powerSrc) {
        addWire(powerSrc, powerSrcTerm, escEntry.part, "VBAT", "power", railV);
        if (gndRef) addWire(gndRef, gndRefTerm, escEntry.part, "GND", "ground", 0);
        addWire(escEntry.part, "VBAT", c.part, "VBAT", "power", railV);
        addWire(escEntry.part, "GND", c.part, "GND", "ground", 0);
      } else if (powerSrc) {
        addWire(powerSrc, powerSrcTerm, c.part, "VBAT", "power", railV);
        if (gndRef) addWire(gndRef, gndRefTerm, c.part, "GND", "ground", 0);
      }
    } else {
      const pTerm = c.profile.terminals.some((t) => t.name === "VIN") ? "VIN" : "5V";
      if (regulatorEntry) {
        addWire(regulatorEntry.part, "OUT5V", c.part, pTerm, "power", 5);
      } else if (powerSrc) {
        addWire(powerSrc, powerSrcTerm, c.part, pTerm, "power", railV);
      }
      if (gndRef && gndRef.id !== c.part.id) {
        addWire(gndRef, gndRefTerm, c.part, "GND", "ground", 0);
      }
    }
  }

  // Assign GPIO pins cleanly from controller pools (no pin ever used twice!)
  const pwmPool = [...(controllerEntry?.profile.pwmPins ?? [])];
  const digPool = [...(controllerEntry?.profile.digitalPins ?? [])];
  const anaPool = [...(controllerEntry?.profile.analogPins ?? [])];
  const usedPins = new Set<string>();

  const claimPin = (preferred: "pwm" | "digital" | "analog", key: string): string | null => {
    const pools =
      preferred === "pwm"
        ? [pwmPool, digPool]
        : preferred === "analog"
          ? [anaPool, digPool]
          : [digPool, pwmPool];
    for (const pool of pools) {
      while (pool.length > 0) {
        const pin = pool.shift()!;
        if (!usedPins.has(pin)) {
          usedPins.add(pin);
          pinMap[key] = pin;
          return pin;
        }
      }
    }
    if (controllerEntry) {
      issues.push({
        id: `no_pin_${key}`,
        severity: "block",
        message: `Controller "${controllerEntry.part.label}" ran out of pins for ${key}.`,
        partId: controllerEntry.part.id,
      });
    }
    return null;
  };

  // Driver + DC motors
  if (driverEntry && powerSrc) {
    addWire(powerSrc, powerSrcTerm, driverEntry.part, "VBAT", "power", railV);
    if (gndRef) addWire(gndRef, gndRefTerm, driverEntry.part, "GND", "ground", 0);
    if (controllerEntry) {
      const ena = claimPin("pwm", `${driverEntry.part.id}_ENA`);
      const in1 = claimPin("digital", `${driverEntry.part.id}_IN1`);
      const in2 = claimPin("digital", `${driverEntry.part.id}_IN2`);
      if (ena) addWire(controllerEntry.part, ena, driverEntry.part, "ENA", "pwm", controllerEntry.profile.logicVoltageV ?? 5);
      if (in1) addWire(controllerEntry.part, in1, driverEntry.part, "IN1", "digital", controllerEntry.profile.logicVoltageV ?? 5);
      if (in2) addWire(controllerEntry.part, in2, driverEntry.part, "IN2", "digital", controllerEntry.profile.logicVoltageV ?? 5);
      if (dcMotors.length >= 2) {
        const in3 = claimPin("digital", `${driverEntry.part.id}_IN3`);
        const in4 = claimPin("digital", `${driverEntry.part.id}_IN4`);
        if (in3) addWire(controllerEntry.part, in3, driverEntry.part, "IN3", "digital", controllerEntry.profile.logicVoltageV ?? 5);
        if (in4) addWire(controllerEntry.part, in4, driverEntry.part, "IN4", "digital", controllerEntry.profile.logicVoltageV ?? 5);
      }
    }
    dcMotors.forEach((m, idx) => {
      const outA = idx === 0 ? "OUT1" : "OUT3";
      const outB = idx === 0 ? "OUT2" : "OUT4";
      addWire(driverEntry.part, outA, m.part, "M+", "motor", railV);
      addWire(driverEntry.part, outB, m.part, "M-", "motor", railV);
    });
  } else if (dcMotors.length > 0) {
    issues.push({
      id: "missing_dc_driver",
      severity: "block",
      message: "DC motors require a motor driver (L298N / TB6612) — never drive motors straight from a board pin.",
      partId: dcMotors[0]!.part.id,
    });
  }

  // ESC + Brushless motors
  if (escEntry) {
    if (controllerEntry) {
      const sigPin = controllerEntry.profile.terminals.some((t) => t.name === "ESC_SIG")
        ? "ESC_SIG"
        : claimPin("pwm", `${escEntry.part.id}_SIG`);
      if (sigPin) addWire(controllerEntry.part, sigPin, escEntry.part, "SIG", "pwm", 3.3);
    }
    if (powerSrc && !wires.some((w) => w.toPartId === escEntry.part.id && w.toTerminal === "VBAT")) {
      addWire(powerSrc, powerSrcTerm, escEntry.part, "VBAT", "power", railV);
      if (gndRef) addWire(gndRef, gndRefTerm, escEntry.part, "GND", "ground", 0);
    }
    bldcMotors.forEach((m, idx) => {
      const port = escEntry.profile.terminals.some((t) => t.name === `M${idx + 1}`) ? `M${idx + 1}` : "M1";
      addWire(escEntry.part, port, m.part, "A", "motor", railV);
    });
  } else if (bldcMotors.length > 0) {
    issues.push({
      id: "missing_esc",
      severity: "block",
      message: "Brushless motors require an ESC — never connect directly to a microcontroller.",
      partId: bldcMotors[0]!.part.id,
    });
  }

  // Servos (power from regulated 5V/BEC or external supply, NEVER from a board GPIO pin!)
  servos.forEach((s) => {
    const pwr = regulatorEntry
      ? { part: regulatorEntry.part, term: "OUT5V", v: 5 }
      : logic5vSrc && logic5vSrc.part.id !== controllerEntry?.part.id
        ? logic5vSrc
        : powerSrc
          ? { part: powerSrc, term: powerSrcTerm, v: railV }
          : null;
    if (pwr) addWire(pwr.part, pwr.term, s.part, "VCC", "power", pwr.v);
    if (gndRef) addWire(gndRef, gndRefTerm, s.part, "GND", "ground", 0);
    if (controllerEntry) {
      const pin = claimPin("pwm", `${s.part.id}_PWM`);
      if (pin) addWire(controllerEntry.part, pin, s.part, "PWM", "pwm", controllerEntry.profile.logicVoltageV ?? 5);
    }
  });

  // Sensors / Displays / Aux
  sensors.forEach((s) => {
    const hasI2c = s.profile.terminals.some((t) => t.name === "SDA");
    const vccTerm = s.profile.terminals.find((t) => t.kind === "power_in")?.name ?? "VCC";
    if (logic5vSrc) addWire(logic5vSrc.part, logic5vSrc.term, s.part, vccTerm, "power", logic5vSrc.v);
    if (gndRef) addWire(gndRef, gndRefTerm, s.part, "GND", "ground", 0);

    if (controllerEntry) {
      if (hasI2c && controllerEntry.profile.terminals.some((t) => t.name === "SDA")) {
        addWire(controllerEntry.part, "SDA", s.part, "SDA", "i2c", controllerEntry.profile.logicVoltageV ?? 5);
        addWire(controllerEntry.part, "SCL", s.part, "SCL", "i2c", controllerEntry.profile.logicVoltageV ?? 5);
      } else if (s.profile.libraryKey === "hc_sr04") {
        const trig = claimPin("digital", `${s.part.id}_TRIG`);
        const echo = claimPin("digital", `${s.part.id}_ECHO`);
        if (trig) addWire(controllerEntry.part, trig, s.part, "TRIG", "digital", 5);
        if (echo) addWire(s.part, "ECHO", controllerEntry.part, echo, "signal", controllerEntry.profile.logicVoltageV ?? 5);
        if ((controllerEntry.profile.logicVoltageV ?? 5) < 5) {
          issues.push({
            id: `vlevel_${s.part.id}`,
            severity: "warn",
            message: `HC-SR04 ECHO outputs 5 V into 3.3 V ${controllerEntry.part.label}; add a 1k/2k voltage divider.`,
            partId: s.part.id,
          });
        }
      } else {
        const sigT = s.profile.terminals.find((t) => t.kind === "digital" || t.kind === "analog")?.name ?? "SIG";
        const pin = claimPin("digital", `${s.part.id}_${sigT}`);
        if (pin) addWire(s.part, sigT, controllerEntry.part, pin, "signal", controllerEntry.profile.logicVoltageV ?? 5);
      }
    }
  });

  // Receivers
  receivers.forEach((r) => {
    if (controllerEntry) {
      if (controllerEntry.profile.terminals.some((t) => t.name === "5V")) {
        addWire(controllerEntry.part, "5V", r.part, "5V", "power", 5);
      } else if (logic5vSrc) {
        addWire(logic5vSrc.part, logic5vSrc.term, r.part, "5V", "power", 5);
      }
      addWire(controllerEntry.part, "GND", r.part, "GND", "ground", 0);
      const uartPin = controllerEntry.profile.terminals.some((t) => t.name === "RX_UART")
        ? "RX_UART"
        : claimPin("digital", `${r.part.id}_TX`);
      if (uartPin) addWire(r.part, "TX", controllerEntry.part, uartPin, "uart", 3.3);
    }
  });

  // Programmatic checks: warn/block if battery missing or switch missing
  if (!batteryEntry && electronicPartIds.length > 0) {
    issues.push({
      id: "missing_battery",
      severity: "warn",
      message: "No battery/power supply found in parts list; add one before building.",
    });
  }
  if (batteryEntry && !switchEntry && !escEntry) {
    issues.push({
      id: "missing_switch",
      severity: "warn",
      message: "No inline power switch listed between battery and electronics.",
    });
  }

  // Check every controller has power & ground wires
  for (const e of eParts) {
    if (e.profile.category === "power" || e.profile.category === "switch") continue;
    if (e.profile.category === "motor_dc" || e.profile.category === "motor_brushless") continue;
    const hasPower = wires.some(
      (w) => (w.toPartId === e.part.id || w.fromPartId === e.part.id) && w.signalType === "power"
    );
    const hasGnd = wires.some(
      (w) => (w.toPartId === e.part.id || w.fromPartId === e.part.id) && w.signalType === "ground"
    );
    if (!hasPower) {
      issues.push({
        id: `unpowered_${e.part.id}`,
        severity: "block",
        message: `${e.part.label} has no power connection.`,
        partId: e.part.id,
      });
    }
    if (!hasGnd) {
      issues.push({
        id: `ungrounded_${e.part.id}`,
        severity: "block",
        message: `${e.part.label} has no ground connection.`,
        partId: e.part.id,
      });
    }
  }

  // Ensure no two blocking duplicate pins
  const ok = !issues.some((i) => i.severity === "block");
  return { wires, issues, ok, safetyNotes, electronicPartIds, pinMap };
}
