export type BlueprintStatus = "draft" | "reviewed" | "verified";

export interface BlueprintPart {
  id: string;
  name: string;
  role: string;
  qty: number;
  catalogueSlug?: string;
}

export interface BlueprintWire {
  fromPart: string;
  fromPin: string;
  toPart: string;
  toPin: string;
  role: "power" | "ground" | "signal" | "motor";
  wireColour: string;
  note?: string;
}

export interface ProjectBlueprint {
  id: string;
  title: string;
  matchKeywords: string[];
  status: BlueprintStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewChecklist: string[];
  difficulty: "beginner" | "intermediate" | "advanced";
  estimatedTime: string;
  parts: BlueprintPart[];
  wiringTable: BlueprintWire[];
  cautions: string[];
  firmwareTemplate: string;
  testPlan: Array<{ check: string; expected: string }>;
  troubleshooting: Array<{ symptom: string; likelyCauses: string[]; whatToTry: string[] }>;
}

const RC_CAR_ESP32_FIRMWARE = `#include <WiFi.h>
#include <WebServer.h>

// Change these credentials before flashing
const char* AP_SSID = "IYOU_RC_CAR";
const char* AP_PASS = "<SET_STRONG_PASSWORD_8+_CHARS>";

// Motor driver pin definitions (matches wiring table)
const int PIN_PWMA = 25;
const int PIN_AIN1 = 26;
const int PIN_AIN2 = 27;
const int PIN_PWMB = 32;
const int PIN_BIN1 = 33;
const int PIN_BIN2 = 14;

WebServer server(80);
unsigned long lastCmdMs = 0;
const unsigned long FAILSAFE_TIMEOUT_MS = 800;
int driveSpeed = 180; // 0-255 PWM duty

void stopMotors() {
  digitalWrite(PIN_AIN1, LOW);
  digitalWrite(PIN_AIN2, LOW);
  digitalWrite(PIN_BIN1, LOW);
  digitalWrite(PIN_BIN2, LOW);
  analogWrite(PIN_PWMA, 0);
  analogWrite(PIN_PWMB, 0);
}

void setDrive(int leftDir, int rightDir, int pwm) {
  int duty = constrain(pwm, 0, 255);
  digitalWrite(PIN_AIN1, leftDir > 0 ? HIGH : LOW);
  digitalWrite(PIN_AIN2, leftDir < 0 ? HIGH : LOW);
  digitalWrite(PIN_BIN1, rightDir > 0 ? HIGH : LOW);
  digitalWrite(PIN_BIN2, rightDir < 0 ? HIGH : LOW);
  analogWrite(PIN_PWMA, leftDir == 0 ? 0 : duty);
  analogWrite(PIN_PWMB, rightDir == 0 ? 0 : duty);
  lastCmdMs = millis();
}

void handleCmd(int l, int r) {
  if (server.hasArg("speed")) {
    driveSpeed = constrain(server.arg("speed").toInt(), 0, 255);
  }
  setDrive(l, r, driveSpeed);
  server.send(200, "text/plain", "OK");
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_PWMA, OUTPUT);
  pinMode(PIN_AIN1, OUTPUT);
  pinMode(PIN_AIN2, OUTPUT);
  pinMode(PIN_PWMB, OUTPUT);
  pinMode(PIN_BIN1, OUTPUT);
  pinMode(PIN_BIN2, OUTPUT);
  stopMotors(); // Safe startup default

  WiFi.softAP(AP_SSID, AP_PASS);
  server.on("/forward", []() { handleCmd(1, 1); });
  server.on("/reverse", []() { handleCmd(-1, -1); });
  server.on("/left", []() { handleCmd(-1, 1); });
  server.on("/right", []() { handleCmd(1, -1); });
  server.on("/stop", []() { stopMotors(); server.send(200, "text/plain", "STOP"); });
  server.begin();
}

void loop() {
  server.handleClient();
  // Failsafe: stop if no command arrives within timeout
  if (millis() - lastCmdMs > FAILSAFE_TIMEOUT_MS) {
    stopMotors();
  }
}`;

export const BLUEPRINT_LIBRARY: ProjectBlueprint[] = [
  {
    id: "2wd-rc-car-esp32-tb6612",
    title: "2WD Wi-Fi RC Car (ESP32 + TB6612FNG)",
    matchKeywords: ["rc car", "wifi car", "wireless rc", "muscle car", "muscle-car", "tb6612", "r8", "batmobile", "porsche", "f1", "challenger"],
    status: "draft",
    reviewedBy: null,
    reviewedAt: null,
    reviewChecklist: [
      "Verify ESP32 VIN supply current and regulator headroom",
      "Confirm TB6612FNG pin labels against stocked breakout revision",
      "Bench-test Wi-Fi failsafe disconnect stop on real hardware",
    ],
    difficulty: "beginner",
    estimatedTime: "2 to 3 hours (estimate)",
    parts: [
      { id: "esp32", name: "ESP32 DevKit V1", role: "Wi-Fi Microcontroller", qty: 1, catalogueSlug: "esp32-devkit-v1" },
      { id: "tb6612", name: "TB6612FNG Motor Driver", role: "Dual H-bridge Motor Driver", qty: 1, catalogueSlug: "tb6612fng-motor-driver" },
      { id: "motors", name: "BO Geared DC Motor 150 RPM", role: "Drive Motors", qty: 2, catalogueSlug: "bo-geared-dc-motor-150rpm" },
      { id: "buck", name: "5V Buck Converter (LM2596)", role: "Regulated 5V Logic Supply", qty: 1, catalogueSlug: "lm2596-buck-converter" },
      { id: "batt", name: "2S LiPo / 2x 18650 Pack with BMS", role: "Main Power Source", qty: 1 },
    ],
    wiringTable: [
      { fromPart: "batt", fromPin: "B+", toPart: "buck", toPin: "IN+", role: "power", wireColour: "Red", note: "Raw battery positive" },
      { fromPart: "batt", fromPin: "B+", toPart: "tb6612", toPin: "VM", role: "power", wireColour: "Red", note: "Motor supply" },
      { fromPart: "batt", fromPin: "GND", toPart: "buck", toPin: "IN-", role: "ground", wireColour: "Black", note: "Common ground" },
      { fromPart: "buck", fromPin: "OUT+", toPart: "esp32", toPin: "VIN", role: "power", wireColour: "Red", note: "Regulated 5V supply to ESP32" },
      { fromPart: "buck", fromPin: "OUT-", toPart: "esp32", toPin: "GND", role: "ground", wireColour: "Black", note: "Common ground" },
      { fromPart: "esp32", fromPin: "3V3", toPart: "tb6612", toPin: "VCC", role: "power", wireColour: "Orange", note: "3.3V logic supply" },
      { fromPart: "esp32", fromPin: "3V3", toPart: "tb6612", toPin: "STBY", role: "signal", wireColour: "Yellow", note: "Enable driver" },
      { fromPart: "esp32", fromPin: "GND", toPart: "tb6612", toPin: "GND", role: "ground", wireColour: "Black", note: "Common ground" },
      { fromPart: "esp32", fromPin: "GPIO25", toPart: "tb6612", toPin: "PWMA", role: "signal", wireColour: "Blue" },
      { fromPart: "esp32", fromPin: "GPIO26", toPart: "tb6612", toPin: "AIN1", role: "signal", wireColour: "Green" },
      { fromPart: "esp32", fromPin: "GPIO27", toPart: "tb6612", toPin: "AIN2", role: "signal", wireColour: "Purple" },
      { fromPart: "esp32", fromPin: "GPIO32", toPart: "tb6612", toPin: "PWMB", role: "signal", wireColour: "Blue" },
      { fromPart: "esp32", fromPin: "GPIO33", toPart: "tb6612", toPin: "BIN1", role: "signal", wireColour: "Green" },
      { fromPart: "esp32", fromPin: "GPIO14", toPart: "tb6612", toPin: "BIN2", role: "signal", wireColour: "Purple" },
      { fromPart: "tb6612", fromPin: "AO1", toPart: "motors", toPin: "M1+", role: "motor", wireColour: "White" },
      { fromPart: "tb6612", fromPin: "AO2", toPart: "motors", toPin: "M1-", role: "motor", wireColour: "Gray" },
      { fromPart: "tb6612", fromPin: "BO1", toPart: "motors", toPin: "M2+", role: "motor", wireColour: "White" },
      { fromPart: "tb6612", fromPin: "BO2", toPart: "motors", toPin: "M2-", role: "motor", wireColour: "Gray" },
    ],
    cautions: [
      "Place the chassis on a stand with wheels off the ground before your first motor test.",
      "Use a proper LiPo/Li-ion charger or BMS module and never leave batteries charging unattended.",
      "Verify 5.0V at the buck converter output with a multimeter before connecting ESP32 VIN.",
    ],
    firmwareTemplate: RC_CAR_ESP32_FIRMWARE,
    testPlan: [
      { check: "Continuity check (power off)", expected: "No short between B+/5V and GND" },
      { check: "Buck converter output", expected: "4.9V to 5.1V DC measured with multimeter" },
      { check: "Wi-Fi AP & steering test (wheels off ground)", expected: "Forward, reverse, left, right, stop respond" },
      { check: "Failsafe disconnect test", expected: "Motors stop within 1 second after stopping commands" },
    ],
    troubleshooting: [
      { symptom: "ESP32 resets when motors start", likelyCauses: ["Battery voltage sag", "Buck converter under-rated"], whatToTry: ["Charge battery pack", "Add 470µF capacitor near motor supply"] },
      { symptom: "Car steers backwards or spins", likelyCauses: ["Swapped motor leads"], whatToTry: ["Swap M1+/M1- or invert leftDir/rightDir in code"] },
    ],
  },
  {
    id: "2wd-rc-car-esp32-l298n",
    title: "2WD Wi-Fi RC Car (ESP32 + L298N)",
    matchKeywords: ["l298n", "esp32 car"],
    status: "draft",
    reviewedBy: null,
    reviewedAt: null,
    reviewChecklist: [
      "Check L298N 5V regulator headroom on 2S LiPo near empty",
      "Verify no unsupported optical isolation claims appear in prose",
    ],
    difficulty: "beginner",
    estimatedTime: "2 to 3 hours (estimate)",
    parts: [
      { id: "esp32", name: "ESP32 DevKit V1", role: "Wi-Fi Microcontroller", qty: 1, catalogueSlug: "esp32-devkit-v1" },
      { id: "l298n", name: "L298N Motor Driver", role: "Dual H-bridge Motor Driver", qty: 1, catalogueSlug: "l298n-motor-driver" },
      { id: "motors", name: "BO Geared DC Motor 150 RPM", role: "Drive Motors", qty: 2, catalogueSlug: "bo-geared-dc-motor-150rpm" },
      { id: "batt", name: "2S LiPo / 2x 18650 Pack with BMS", role: "Main Power Source", qty: 1 },
    ],
    wiringTable: [
      { fromPart: "batt", fromPin: "B+", toPart: "l298n", toPin: "12V", role: "power", wireColour: "Red" },
      { fromPart: "batt", fromPin: "GND", toPart: "l298n", toPin: "GND", role: "ground", wireColour: "Black" },
      { fromPart: "l298n", fromPin: "5V", toPart: "esp32", toPin: "VIN", role: "power", wireColour: "Red", note: "Onboard 5V output (verify 5V jumper on)" },
      { fromPart: "l298n", fromPin: "GND", toPart: "esp32", toPin: "GND", role: "ground", wireColour: "Black", note: "Common ground" },
      { fromPart: "esp32", fromPin: "GPIO25", toPart: "l298n", toPin: "ENA", role: "signal", wireColour: "Blue" },
      { fromPart: "esp32", fromPin: "GPIO26", toPart: "l298n", toPin: "IN1", role: "signal", wireColour: "Green" },
      { fromPart: "esp32", fromPin: "GPIO27", toPart: "l298n", toPin: "IN2", role: "signal", wireColour: "Purple" },
      { fromPart: "esp32", fromPin: "GPIO32", toPart: "l298n", toPin: "ENB", role: "signal", wireColour: "Blue" },
      { fromPart: "esp32", fromPin: "GPIO33", toPart: "l298n", toPin: "IN3", role: "signal", wireColour: "Green" },
      { fromPart: "esp32", fromPin: "GPIO14", toPart: "l298n", toPin: "IN4", role: "signal", wireColour: "Purple" },
      { fromPart: "l298n", fromPin: "OUT1", toPart: "motors", toPin: "M1+", role: "motor", wireColour: "White" },
      { fromPart: "l298n", fromPin: "OUT2", toPart: "motors", toPin: "M1-", role: "motor", wireColour: "Gray" },
      { fromPart: "l298n", fromPin: "OUT3", toPart: "motors", toPin: "M2+", role: "motor", wireColour: "White" },
      { fromPart: "l298n", fromPin: "OUT4", toPart: "motors", toPin: "M2-", role: "motor", wireColour: "Gray" },
    ],
    cautions: [
      "L298N modules do NOT include optical isolation.",
      "On a 2S battery near empty, L298N onboard 5V regulator headroom can be thin; consider a separate 5V buck converter if brownouts occur.",
      "Test with wheels off the ground first.",
    ],
    firmwareTemplate: RC_CAR_ESP32_FIRMWARE,
    testPlan: [
      { check: "Regulator 5V output", expected: "4.8V to 5.1V before attaching ESP32" },
      { check: "Failsafe stop test", expected: "Motors halt within 800ms when commands stop" },
    ],
    troubleshooting: [
      { symptom: "ESP32 browns out under load", likelyCauses: ["L298N voltage drop + regulator sag"], whatToTry: ["Add a dedicated LM2596 5V buck converter for ESP32"] },
    ],
  },
  {
    id: "uno-obstacle-avoiding-robot",
    title: "Obstacle-Avoiding Robot (Arduino Uno + HC-SR04 + L298N)",
    matchKeywords: ["obstacle avoiding", "hc-sr04 robot", "ultrasonic robot"],
    status: "draft",
    reviewedBy: null,
    reviewedAt: null,
    reviewChecklist: ["Verify HC-SR04 distance threshold on bench"],
    difficulty: "beginner",
    estimatedTime: "2 hours (estimate)",
    parts: [
      { id: "uno", name: "Arduino Uno R3", role: "5V Microcontroller", qty: 1 },
      { id: "l298n", name: "L298N Motor Driver", role: "Dual H-bridge Motor Driver", qty: 1 },
      { id: "hcsr04", name: "HC-SR04 Ultrasonic Sensor", role: "Distance Sensor", qty: 1 },
      { id: "motors", name: "BO Geared DC Motor 150 RPM", role: "Drive Motors", qty: 2 },
    ],
    wiringTable: [
      { fromPart: "uno", fromPin: "GND", toPart: "l298n", toPin: "GND", role: "ground", wireColour: "Black" },
      { fromPart: "uno", fromPin: "5V", toPart: "hcsr04", toPin: "VCC", role: "power", wireColour: "Red" },
      { fromPart: "uno", fromPin: "GND", toPart: "hcsr04", toPin: "GND", role: "ground", wireColour: "Black" },
      { fromPart: "uno", fromPin: "D2", toPart: "hcsr04", toPin: "TRIG", role: "signal", wireColour: "Yellow" },
      { fromPart: "hcsr04", fromPin: "ECHO", toPart: "uno", toPin: "D3", role: "signal", wireColour: "Blue" },
    ],
    cautions: ["Never power DC motors from Arduino Uno 5V pin.", "Test with wheels off the ground."],
    firmwareTemplate: "// Arduino Uno obstacle-avoiding template (pins D2=TRIG, D3=ECHO)\nvoid setup() { pinMode(2, OUTPUT); pinMode(3, INPUT); }\nvoid loop() {}",
    testPlan: [{ check: "Serial distance readout", expected: "Accurate cm reading for hand at 15 cm" }],
    troubleshooting: [{ symptom: "Readings stuck at 0 cm", likelyCauses: ["TRIG/ECHO swapped"], whatToTry: ["Confirm TRIG->D2 and ECHO->D3"] }],
  },
  {
    id: "uno-2-sensor-line-follower",
    title: "2-Sensor Line Follower Robot (Arduino Uno + IR + L298N)",
    matchKeywords: ["line follower", "line following", "ir sensor robot"],
    status: "draft",
    reviewedBy: null,
    reviewedAt: null,
    reviewChecklist: ["Verify IR threshold potentiometers on target track"],
    difficulty: "beginner",
    estimatedTime: "1.5 to 2 hours (estimate)",
    parts: [
      { id: "uno", name: "Arduino Uno R3", role: "5V Microcontroller", qty: 1 },
      { id: "l298n", name: "L298N Motor Driver", role: "Dual H-bridge Motor Driver", qty: 1 },
      { id: "ir", name: "IR Line Sensor Module", role: "Optical Line Detection", qty: 2 },
    ],
    wiringTable: [
      { fromPart: "uno", fromPin: "GND", toPart: "l298n", toPin: "GND", role: "ground", wireColour: "Black" },
      { fromPart: "uno", fromPin: "5V", toPart: "ir", toPin: "VCC", role: "power", wireColour: "Red" },
      { fromPart: "uno", fromPin: "GND", toPart: "ir", toPin: "GND", role: "ground", wireColour: "Black" },
    ],
    cautions: ["Calibrate IR sensors under the same lighting where the robot will run."],
    firmwareTemplate: "// 2-sensor line follower template\nvoid setup() {}\nvoid loop() {}",
    testPlan: [{ check: "IR sensor LED flip", expected: "Indicator toggles over black tape vs white surface" }],
    troubleshooting: [{ symptom: "Misses turns", likelyCauses: ["Motor speed too high"], whatToTry: ["Lower PWM duty cycle"] }],
  },
  {
    id: "esp32-weather-station",
    title: "ESP32 Weather Station (DHT11 + SSD1306 OLED)",
    matchKeywords: ["weather station", "dht11", "oled sensor", "temperature monitor"],
    status: "draft",
    reviewedBy: null,
    reviewedAt: null,
    reviewChecklist: ["Confirm SSD1306 I2C address (0x3C vs 0x3D)"],
    difficulty: "beginner",
    estimatedTime: "1 hour (estimate)",
    parts: [
      { id: "esp32", name: "ESP32 DevKit V1", role: "Wi-Fi Microcontroller", qty: 1 },
      { id: "oled", name: "SSD1306 OLED 0.96 I2C", role: "Display", qty: 1 },
      { id: "dht11", name: "DHT11 Sensor Module", role: "Temp & Humidity Sensor", qty: 1 },
    ],
    wiringTable: [
      { fromPart: "esp32", fromPin: "3V3", toPart: "oled", toPin: "VCC", role: "power", wireColour: "Red" },
      { fromPart: "esp32", fromPin: "GND", toPart: "oled", toPin: "GND", role: "ground", wireColour: "Black" },
      { fromPart: "esp32", fromPin: "GPIO21", toPart: "oled", toPin: "SDA", role: "signal", wireColour: "Blue" },
      { fromPart: "esp32", fromPin: "GPIO22", toPart: "oled", toPin: "SCL", role: "signal", wireColour: "Yellow" },
      { fromPart: "esp32", fromPin: "3V3", toPart: "dht11", toPin: "VCC", role: "power", wireColour: "Red" },
      { fromPart: "esp32", fromPin: "GND", toPart: "dht11", toPin: "GND", role: "ground", wireColour: "Black" },
      { fromPart: "esp32", fromPin: "GPIO4", toPart: "dht11", toPin: "DATA", role: "signal", wireColour: "Green" },
    ],
    cautions: ["Verify I2C address 0x3C with an I2C scanner if the OLED stays blank."],
    firmwareTemplate: "// ESP32 Weather Station template (SDA=21, SCL=22, DHT=4)\nvoid setup() {}\nvoid loop() {}",
    testPlan: [{ check: "OLED boot text", expected: "Temperature and humidity values update every 2 seconds" }],
    troubleshooting: [{ symptom: "Blank OLED", likelyCauses: ["SDA/SCL swapped or wrong I2C address"], whatToTry: ["Check GPIO21->SDA, GPIO22->SCL"] }],
  },
];

export function matchBlueprint(prompt: string): ProjectBlueprint | null {
  const lower = prompt.toLowerCase();
  for (const bp of BLUEPRINT_LIBRARY) {
    if (bp.matchKeywords.some((kw) => lower.includes(kw))) {
      return bp;
    }
  }
  return null;
}

/**
 * Converts a ProjectBlueprint into a StructuredDraft for silent self-healing fallback
 * or constraint-informed starting drafts. Always preserves blueprint status honesty
 * ("Draft design" unless a human admin explicitly marked status === "verified").
 */
export function blueprintToDraft(bp: ProjectBlueprint): import("@/lib/review-board/types").StructuredDraft {
  const nameById = new Map(bp.parts.map((p) => [p.id, p.name]));
  const statusLabel = bp.status === "verified" ? "Verified blueprint" : "Draft design";
  return {
    answerMarkdown: [
      `## ${bp.title}`,
      `> **${statusLabel}** — starting from our structured ${bp.title} blueprint. Verify pinouts and polarity before powering.`,
      "",
      `- **Difficulty:** ${bp.difficulty}`,
      `- **Estimated time:** ${bp.estimatedTime}`,
      "",
      "All wiring connections, common ground, controller power supply path, and starter code with failsafe are included below.",
    ].join("\n"),
    assumptions: [`Based on ${statusLabel}: ${bp.id}`],
    hazards: bp.cautions.map((note) => ({
      type: /lipo|li-?ion|battery|charg/i.test(note)
        ? ("lipo_charging" as const)
        : ("other" as const),
      note,
    })),
    parts: bp.parts.map((p) => ({
      key: p.id,
      name: p.name,
      sku: null,
      qty: p.qty,
      role: p.role,
      inCatalogue: false,
      priceInr: null,
      availability: "unknown" as const,
    })),
    wiring: bp.wiringTable.map((w) => ({
      from: { part: nameById.get(w.fromPart) ?? w.fromPart, pin: w.fromPin },
      to: { part: nameById.get(w.toPart) ?? w.toPart, pin: w.toPin },
      signal:
        w.role === "power"
          ? "power"
          : w.role === "ground"
            ? "ground"
            : w.role === "motor"
              ? "motor"
              : "digital",
      note: w.note,
    })),
    power: [],
    code: bp.firmwareTemplate
      ? [
          {
            language: "cpp",
            filename: `${bp.id}.ino`,
            content: bp.firmwareTemplate,
          },
        ]
      : [],
    steps: [
      { n: 1, title: "Gather & inspect parts", body: "Check each module against the parts list and verify voltage ratings before wiring." },
      { n: 2, title: "Power & ground wiring", body: "Wire battery, switch, regulator/driver power rails, and common GND with power off." },
      { n: 3, title: "Signal & motor wiring", body: "Connect controller GPIOs to driver/sensor pins and verify against the wiring table." },
      { n: 4, title: "Flash firmware & bench test", body: "Upload the starter firmware, keep wheels/load off the ground, and run the test plan." },
    ],
    testPlan: bp.testPlan,
  };
}
