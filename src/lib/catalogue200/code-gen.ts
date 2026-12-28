import type { CheckedNetlist } from "../studio/electronics";
import type { CatalogueEntry } from "./types";

/**
 * Generates clean starter Arduino / ESP32 / Flight-Controller configuration code
 * directly from the checked netlist `pinMap` so pins in code can NEVER disagree
 * with the wiring diagram.
 */
export function generatePinSyncedCode(entry: CatalogueEntry, netlist: CheckedNetlist): string {
  const header = `// ${entry.displayName} (${entry.id})
// Original concept. Not affiliated with any brand.
// Controller: ${entry.controller}
// Status: draft (not compile-checked — verify pinout and voltage before powering)
`;

  if (entry.controller === "flight_controller_board") {
    const motorCount = Number(entry.params.rotors ?? 4);
    return `${header}// Betaflight / INAV CLI starter configuration
set motor_pwm_protocol = DSHOT300
set small_angle = 180
# Verify ${motorCount} motor spin directions (CW/CCW) with props REMOVED!
# Netlist signals:
${netlist.wires.slice(0, 12).map((w) => `# - ${w.label} (${w.signalType}, ${w.voltageV}V)`).join("\n")}
save
`;
  }

  const pinEntries = Object.entries(netlist.pinMap);
  const defines =
    pinEntries.length > 0
      ? pinEntries
          .map(([k, pin]) => {
            const constName = `PIN_${k.replace(/[^a-zA-Z0-9]+/g, "_").toUpperCase()}`;
            const pinVal = pin.replace(/^GPIO/, "");
            return `const int ${constName} = ${/^\d+$/.test(pinVal) ? pinVal : pinVal.replace(/^D/, "")}; // ${pin}`;
          })
          .join("\n")
      : `// No discrete GPIO pins mapped in netlist.`;

  const isEsp = entry.controller === "esp32_devkit";
  return `${header}${isEsp ? "#include <WiFi.h>\n" : ""}
// Pin assignments auto-generated from checked netlist:
${defines}

void setup() {
  Serial.begin(${isEsp ? "115200" : "9600"});
${pinEntries
  .filter(([k]) => !k.includes("ECHO"))
  .map(([k]) => `  pinMode(PIN_${k.replace(/[^a-zA-Z0-9]+/g, "_").toUpperCase()}, OUTPUT);`)
  .join("\n")}
  Serial.println("${entry.displayName} ready");
}

void loop() {
  // Replace with your control logic for: ${entry.features.slice(0, 3).join(", ")}
  delay(50);
}
`;
}
