import type { DesignCheckReport } from "@/lib/workspace/rules";

export type DebugSymptomId =
  | "random_resets"
  | "garbage_sensor"
  | "parts_dont_fit"
  | "overheating"
  | "unstable_wireless"
  | "print_warps"
  | "battery_drains_fast"
  | "bench_works_field_fails";

export interface DebugStep {
  id: string;
  phase: "Isolate" | "Power First" | "Connections" | "Software" | "One Change" | "Swap Known-Good";
  prompt: string;
  ifYes: string;
  ifNo: string;
}

export interface DebugSymptomFlow {
  id: DebugSymptomId;
  label: string;
  steps: DebugStep[];
}

export const DEBUG_SYMPTOM_FLOWS: DebugSymptomFlow[] = [
  {
    id: "random_resets",
    label: "Random resets",
    steps: [
      { id: "r1", phase: "Isolate", prompt: "Does the board still reset when motors/relays are disconnected?", ifYes: "Power or MCU code issue — proceed to Power First.", ifNo: "Load-induced brownout or inductive spike on motor/relay rail." },
      { id: "r2", phase: "Power First", prompt: "Does the 5V/3.3V rail stay within 5% of nominal under peak load?", ifYes: "Power rail is stable; check Connections and Software.", ifNo: "Add bulk decoupling (470uF) or use a higher-current supply." },
      { id: "r3", phase: "Connections", prompt: "Are all grounds tied to a single common ground and reset/EN pins pulled up?", ifYes: "Check Software watchdogs / stack overflow.", ifNo: "Fix floating GND or missing EN pull-up resistor." },
      { id: "r4", phase: "Software", prompt: "Does a minimal blink sketch run without resetting?", ifYes: "Issue is in firmware (memory leak, WDT, or ISR).", ifNo: "Swap known-good MCU board to rule out hardware damage." },
    ],
  },
  {
    id: "garbage_sensor",
    label: "Garbage sensor readings",
    steps: [
      { id: "g1", phase: "Power First", prompt: "Is the sensor receiving its rated VCC (3.3V vs 5V)?", ifYes: "Check Connections next.", ifNo: "Correct supply rail voltage." },
      { id: "g2", phase: "Connections", prompt: "Is sensor GND connected to MCU GND with short wires (< 20 cm)?", ifYes: "Check I2C pull-ups / logic levels / baud rate.", ifNo: "Connect common ground and shorten jumper wires." },
      { id: "g3", phase: "Swap Known-Good", prompt: "Does a known-good example sketch read stable values?", ifYes: "Compare timing/filtering in your firmware.", ifNo: "Swap sensor module to verify hardware." },
    ],
  },
  {
    id: "parts_dont_fit",
    label: "Parts don't fit",
    steps: [
      { id: "f1", phase: "Isolate", prompt: "Did you measure physical board + connector heights with calipers?", ifYes: "Add 0.3–0.5 mm FDM print clearance per side.", ifNo: "Measure actual part dimensions including headers and USB plug." },
      { id: "f2", phase: "One Change", prompt: "Check 3D Studio reference body alignment before re-printing.", ifYes: "Update parameter and export revised STL.", ifNo: "Enable reference body overlay in 3D Studio." },
    ],
  },
  {
    id: "overheating",
    label: "Overheating",
    steps: [
      { id: "o1", phase: "Power First", prompt: "Is any linear regulator dropping > 3V at > 200 mA?", ifYes: "High P = (Vin - Vout) * I dissipation — switch to a buck converter.", ifNo: "Check for partial shorts or stalled motors." },
      { id: "o2", phase: "Isolate", prompt: "Disconnect loads one at a time: does the hot component cool down?", ifYes: "The last disconnected load is drawing excessive current.", ifNo: "Check polarity and pinout on the hot IC." },
    ],
  },
  {
    id: "unstable_wireless",
    label: "Unstable Wi-Fi / Bluetooth",
    steps: [
      { id: "w1", phase: "Power First", prompt: "Can the 3.3V supply deliver 500 mA bursts without dipping?", ifYes: "Check antenna clearance.", ifNo: "ESP32/Wi-Fi TX bursts require >= 500 mA and a local 100uF cap." },
      { id: "w2", phase: "Isolate", prompt: "Is the PCB antenna clear of metal enclosures and motor wires?", ifYes: "Check channel interference or RSSI.", ifNo: "Relocate antenna outside metal shielding." },
    ],
  },
  {
    id: "print_warps",
    label: "Print warps",
    steps: [
      { id: "p1", phase: "One Change", prompt: "Is the bed clean and heated (60°C PLA / 80°C PETG)?", ifYes: "Add a 5 mm brim and reduce part-cooling fan on first 3 layers.", ifNo: "Clean bed with IPA and set bed temperature." },
    ],
  },
  {
    id: "battery_drains_fast",
    label: "Battery drains fast",
    steps: [
      { id: "b1", phase: "Power First", prompt: "Measure idle and active current with a multimeter in series.", ifYes: "Compare measured mA against Design Checks power budget.", ifNo: "Measure actual draw before changing battery." },
      { id: "b2", phase: "Software", prompt: "Are deep-sleep / peripheral power-down modes enabled between samples?", ifYes: "Check regulator quiescent current.", ifNo: "Enable sleep modes and turn off status LEDs." },
    ],
  },
  {
    id: "bench_works_field_fails",
    label: "Works on the bench, fails in the field",
    steps: [
      { id: "bf1", phase: "Power First", prompt: "Are you using the same power source (battery vs USB) in the field?", ifYes: "Check temperature, vibration, and cable strain relief.", ifNo: "Test on the field battery under full mechanical load." },
      { id: "bf2", phase: "Connections", prompt: "Are all dupont jumpers replaced with soldered/locked connectors?", ifYes: "Check EMI/noise from motors or long sensor leads.", ifNo: "Secure or solder loose jumper connections." },
    ],
  },
];

export function derivePossibleCauses(
  symptom: DebugSymptomId,
  report: DesignCheckReport
): string[] {
  const causes: string[] = [];
  for (const r of report.results) {
    if (r.status === "fail" || r.status === "warn") {
      if (
        (symptom === "random_resets" || symptom === "battery_drains_fast" || symptom === "unstable_wireless") &&
        r.rule === "current_budget"
      ) {
        causes.push(`Possible cause: ${r.title}`);
      } else if (symptom === "overheating" && r.rule === "thermal_dissipation") {
        causes.push(`Possible cause: ${r.title}`);
      } else if (symptom === "garbage_sensor" && (r.rule === "logic_level_mismatch" || r.rule === "missing_ground")) {
        causes.push(`Possible cause: ${r.title}`);
      }
    }
  }
  if (causes.length === 0 && report.counts.fail > 0) {
    causes.push(`Possible cause: ${report.counts.fail} unresolved Design Check failure(s) in project.`);
  }
  return causes;
}
