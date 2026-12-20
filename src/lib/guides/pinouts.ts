export interface PinoutEntry {
  partKey: string;
  verified: boolean;
  pins: string[];
  logicLevelV?: number;
}

const VERIFIED_PINOUTS: Record<string, { pins: string[]; logicLevelV?: number }> = {
  "esp32-devkit-v1": {
    pins: [
      "3V3", "EN", "VP", "VN", "GPIO34", "GPIO35", "GPIO32", "GPIO33",
      "GPIO25", "GPIO26", "GPIO27", "GPIO14", "GPIO12", "GND", "GPIO13",
      "VIN", "GPIO23", "GPIO22", "TX0", "RX0", "GPIO21", "GPIO19", "GPIO18",
      "GPIO5", "GPIO17", "GPIO16", "GPIO4", "GPIO2", "GPIO15",
    ],
    logicLevelV: 3.3,
  },
  "uno-r3-compatible-board-ch340": {
    pins: [
      "5V", "3.3V", "VIN", "GND", "RESET", "A0", "A1", "A2", "A3", "A4", "A5",
      "D0", "D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9", "D10", "D11", "D12", "D13",
    ],
    logicLevelV: 5,
  },
  "arduino-uno-r3-genuine": {
    pins: [
      "5V", "3.3V", "VIN", "GND", "RESET", "A0", "A1", "A2", "A3", "A4", "A5",
      "D0", "D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9", "D10", "D11", "D12", "D13",
    ],
    logicLevelV: 5,
  },
  "hc-sr04-ultrasonic-sensor": {
    pins: ["VCC", "TRIG", "ECHO", "GND"],
    logicLevelV: 5,
  },
  "l298n-motor-driver": {
    pins: ["12V", "GND", "5V", "ENA", "IN1", "IN2", "IN3", "IN4", "ENB", "OUT1", "OUT2", "OUT3", "OUT4"],
    logicLevelV: 5,
  },
  "tb6612fng-motor-driver": {
    pins: ["VM", "VCC", "GND", "PWMA", "AIN1", "AIN2", "STBY", "BIN1", "BIN2", "PWMB", "AO1", "AO2", "BO1", "BO2"],
    logicLevelV: 3.3,
  },
  "sg90-micro-servo": {
    pins: ["VCC", "GND", "SIGNAL"],
    logicLevelV: 5,
  },
  "ssd1306-oled-096-i2c": {
    pins: ["VCC", "GND", "SCL", "SDA"],
    logicLevelV: 3.3,
  },
  "dht11-sensor-module": {
    pins: ["VCC", "DATA", "GND"],
    logicLevelV: 5,
  },
  "4ch-logic-level-shifter": {
    pins: ["HV", "GND", "HV1", "HV2", "HV3", "HV4", "LV", "LV1", "LV2", "LV3", "LV4"],
  },
};

function normalizeKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function lookupPinout(
  partNameOrSlug: string,
  usedPins: string[] = []
): PinoutEntry {
  const norm = normalizeKey(partNameOrSlug);

  // Direct or partial match against verified pinout keys
  for (const [key, entry] of Object.entries(VERIFIED_PINOUTS)) {
    if (norm === key || norm.includes(key) || key.includes(norm)) {
      return {
        partKey: key,
        verified: true,
        pins: entry.pins,
        logicLevelV: entry.logicLevelV,
      };
    }
  }

  // Fallback for common aliases
  if (norm.includes("esp32")) {
    const e = VERIFIED_PINOUTS["esp32-devkit-v1"]!;
    return { partKey: "esp32-devkit-v1", verified: true, pins: e.pins, logicLevelV: e.logicLevelV };
  }
  if (norm.includes("arduino-uno") || norm.includes("uno-r3")) {
    const e = VERIFIED_PINOUTS["uno-r3-compatible-board-ch340"]!;
    return { partKey: "uno-r3-compatible-board-ch340", verified: true, pins: e.pins, logicLevelV: e.logicLevelV };
  }
  if (norm.includes("hc-sr04") || norm.includes("hcsr04")) {
    const e = VERIFIED_PINOUTS["hc-sr04-ultrasonic-sensor"]!;
    return { partKey: "hc-sr04-ultrasonic-sensor", verified: true, pins: e.pins, logicLevelV: e.logicLevelV };
  }
  if (norm.includes("l298n")) {
    const e = VERIFIED_PINOUTS["l298n-motor-driver"]!;
    return { partKey: "l298n-motor-driver", verified: true, pins: e.pins, logicLevelV: e.logicLevelV };
  }
  if (norm.includes("tb6612")) {
    const e = VERIFIED_PINOUTS["tb6612fng-motor-driver"]!;
    return { partKey: "tb6612fng-motor-driver", verified: true, pins: e.pins, logicLevelV: e.logicLevelV };
  }
  if (norm.includes("level-shifter") || norm.includes("logic-level")) {
    const e = VERIFIED_PINOUTS["4ch-logic-level-shifter"]!;
    return { partKey: "4ch-logic-level-shifter", verified: true, pins: e.pins };
  }

  return {
    partKey: norm,
    verified: false,
    pins: Array.from(new Set(usedPins)),
  };
}
