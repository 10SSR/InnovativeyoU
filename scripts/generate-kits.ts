/**
 * Kit Catalogue Generator & Seeder (160+ kits across 6 families).
 * - Uses ONLY real catalogue products + explicit placeholder products (availability: "coming_soon", price: 0, stock: 0).
 * - Writes docs/kit-parts-to-source.csv for every placeholder part.
 * - Enforces IP/naming guard, compatibility rule engine, and India compliance gates.
 * - Supports --batch=N (approx 25 kits per batch) or --all (default) and --dry-run.
 *
 * Usage: node scripts/generate-kits.ts [--batch=1] [--dry-run]
 */
import fs from "node:fs";
import path from "node:path";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { checkIpAndNaming } from "../src/lib/kits/ip-guard.ts";
import { evaluateKitCompliance } from "../src/lib/kits/compliance.ts";
import { evaluateCompatibility } from "../src/lib/compat/engine.ts";
import type { Kit, KitItem, Product } from "../src/types/domain.ts";

// Load .env.local
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    let v = trimmed.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const batchArg = args.find((a) => a.startsWith("--batch="));
const targetBatch = batchArg ? Number(batchArg.split("=")[1]) : null;

interface PlaceholderDef {
  id: string;
  sku: string;
  name: string;
  partType: string;
  requiredSpecs: string;
  budgetBand: string;
  categoryId: string;
  tags: string[];
  wirelessBands?: string[];
  role?: string;
}

const PLACEHOLDER_PRODUCTS: PlaceholderDef[] = [
  { id: "fc-f4-aio", sku: "PH-FC-F4AIO", name: "F4 Flight Controller AIO (20x20 / 30.5x30.5)", partType: "Flight Controller", requiredSpecs: "F405/F411 MCU, Betaflight/INAV, OSD, 5V BEC", budgetBand: "₹1,800-₹3,200", categoryId: "drone-parts", tags: ["drone", "flight-controller"] },
  { id: "whoop-frame-65mm", sku: "PH-FRM-65", name: "65mm Micro Whoop Ducted Frame", partType: "Micro Drone Frame", requiredSpecs: "65mm wheelbase, 31mm prop support, polypropylene", budgetBand: "₹250-₹450", categoryId: "drone-parts", tags: ["drone", "whoop", "micro"] },
  { id: "cinewhoop-frame-3in", sku: "PH-FRM-CW3", name: "3-Inch Ducted Cinewhoop Frame", partType: "Cinewhoop Frame", requiredSpecs: "140-150mm wheelbase, EVA ducts, camera mount", budgetBand: "₹1,200-₹2,200", categoryId: "drone-parts", tags: ["drone", "cinewhoop"] },
  { id: "frame-3in-efficient", sku: "PH-FRM-3IN", name: "3-Inch Lightweight Carbon Frame", partType: "3-Inch Drone Frame", requiredSpecs: "3mm carbon arms, 130-140mm wheelbase", budgetBand: "₹700-₹1,200", categoryId: "drone-parts", tags: ["drone", "3-inch"] },
  { id: "frame-5in-freestyle", sku: "PH-FRM-5IN", name: "5-Inch Carbon Freestyle Drone Frame", partType: "5-Inch Drone Frame", requiredSpecs: "220mm wheelbase, 5mm arms, 30.5x30.5 mount", budgetBand: "₹1,400-₹2,400", categoryId: "drone-parts", tags: ["drone", "5-inch", "freestyle"] },
  { id: "frame-7in-longrange", sku: "PH-FRM-7IN", name: "7-Inch Long-Range Carbon Frame", partType: "7-Inch Drone Frame", requiredSpecs: "295mm wheelbase, 6mm arms, GPS mount", budgetBand: "₹2,000-₹3,500", categoryId: "drone-parts", tags: ["drone", "7-inch", "long-range"] },
  { id: "frame-8in-heavylift", sku: "PH-FRM-8IN", name: "8-Inch Heavy-Lift Multi-Rotor Frame", partType: "8-Inch Drone Frame", requiredSpecs: "360mm+ wheelbase, payload plate, carbon", budgetBand: "₹3,000-₹5,500", categoryId: "drone-parts", tags: ["drone", "heavy-lift"] },
  { id: "bldc-whoop-motor-4pk", sku: "PH-MTR-0802", name: "0802 Brushless Micro Motors (Set of 4)", partType: "Micro Brushless Motors", requiredSpecs: "19000KV-22000KV, 1S-2S, 1mm shaft", budgetBand: "₹1,600-₹2,400", categoryId: "drone-parts", tags: ["drone", "whoop", "motor"] },
  { id: "bldc-2207-motor-4pk", sku: "PH-MTR-2207", name: "2207 1800KV Brushless Motors (Set of 4)", partType: "5-Inch Brushless Motors", requiredSpecs: "4S-6S, 5mm prop shaft, M3 mount", budgetBand: "₹3,200-₹4,800", categoryId: "drone-parts", tags: ["drone", "5-inch", "motor"] },
  { id: "esc-4in1-45a", sku: "PH-ESC-45A", name: "4-in-1 BLHeli_S 45A ESC", partType: "4-in-1 Drone ESC", requiredSpecs: "3-6S LiPo, DShot600, 30.5x30.5mm", budgetBand: "₹2,200-₹3,600", categoryId: "drone-parts", tags: ["drone", "esc"] },
  { id: "propellers-5in-4pk", sku: "PH-PRP-5045", name: "5-Inch 3-Blade Propellers (2CW+2CCW)", partType: "5-Inch Propellers", requiredSpecs: "5x4.5x3 polycarbonate, 5mm hub", budgetBand: "₹150-₹280", categoryId: "drone-parts", tags: ["drone", "propeller"] },
  { id: "fpv-camera-vtx-combo", sku: "PH-FPV-CAM", name: "Analog FPV Camera + 5.8GHz VTX Combo", partType: "FPV Camera & VTX", requiredSpecs: "1200TVL, 25-400mW 5.8GHz", budgetBand: "₹1,800-₹3,000", categoryId: "drone-parts", tags: ["drone", "fpv", "camera"], wirelessBands: ["5.8GHz"] },
  { id: "fpv-goggles-box", sku: "PH-FPV-GOG", name: "5.8GHz Box FPV Goggles (4.3-inch)", partType: "FPV Goggles", requiredSpecs: "40ch 5.8GHz diversity receiver, DVR", budgetBand: "₹4,500-₹7,000", categoryId: "drone-parts", tags: ["drone", "fpv", "goggles"], wirelessBands: ["5.8GHz"] },
  { id: "rc-radio-tx-rx-24g", sku: "PH-RC-TXRX", name: "6-Channel 2.4GHz RC Transmitter & Receiver", partType: "RC Radio TX/RX", requiredSpecs: "2.4GHz AFHDS/ELRS, 6+ channels, PPM/SBUS", budgetBand: "₹2,800-₹4,500", categoryId: "communication", tags: ["drone", "rc-car", "radio"], wirelessBands: ["2.4GHz"] },
  { id: "lipo-balance-charger", sku: "PH-CHG-B6", name: "2S-4S LiPo Balance Charger", partType: "LiPo Balance Charger", requiredSpecs: "2S-4S JST-XH balance port, 20W+", budgetBand: "₹650-₹1,400", categoryId: "power-batteries", tags: ["drone", "rc-car", "charger"] },
  { id: "payload-drop-servo-kit", sku: "PH-DRP-MOD", name: "Servo Payload Release Mechanism", partType: "Payload Drop Module", requiredSpecs: "PWM servo latch, 5V input", budgetBand: "₹250-₹450", categoryId: "drone-parts", tags: ["drone", "payload"] },
  // RC Car & Vehicle Chassis Placeholders
  { id: "rc-formula-chassis", sku: "PH-RC-FRM", name: "Formula-Style Open-Wheel RC Chassis Kit", partType: "Open-Wheel RC Chassis", requiredSpecs: "1/10 or 1/12 polycarbonate body + chassis", budgetBand: "₹1,200-₹2,200", categoryId: "motors", tags: ["rc-car", "formula-style", "open-wheel"] },
  { id: "rc-armored-chassis", sku: "PH-RC-ARM", name: "Stealth Armored RC Chassis Shell & Frame", partType: "Armored RC Chassis", requiredSpecs: "Matte angular ABS shell + 4WD base", budgetBand: "₹1,100-₹2,000", categoryId: "motors", tags: ["rc-car", "stealth armored", "armored"] },
  { id: "rc-buggy-4wd-chassis", sku: "PH-RC-BGY", name: "Off-Road 4WD Buggy Chassis with Shocks", partType: "4WD Buggy Chassis", requiredSpecs: "Oil-filled shocks, knobby tires, 4WD", budgetBand: "₹1,400-₹2,600", categoryId: "motors", tags: ["rc-car", "buggy", "off-road"] },
  { id: "rc-crawler-4wd-chassis", sku: "PH-RC-CRW", name: "High-Torque Rock Crawler 4WD Chassis", partType: "Rock Crawler Chassis", requiredSpecs: "High-clearance axles, soft crawler tires", budgetBand: "₹1,800-₹3,200", categoryId: "motors", tags: ["rc-car", "crawler"] },
  { id: "rc-drift-chassis", sku: "PH-RC-DRF", name: "On-Road Drift RC Chassis with Slick Tires", partType: "Drift RC Chassis", requiredSpecs: "1/10 belt/shaft 4WD, hard drift tires", budgetBand: "₹1,300-₹2,400", categoryId: "motors", tags: ["rc-car", "drift"] },
  { id: "rc-tank-tracked-chassis", sku: "PH-RC-TNK", name: "Tracked Tank-Style Robot Chassis", partType: "Tracked Tank Chassis", requiredSpecs: "Dual treads, aluminum/ABS deck, 2x DC motors", budgetBand: "₹900-₹1,800", categoryId: "motors", tags: ["rc-car", "robot", "tank", "tracked"] },
  { id: "rc-boat-hull-kit", sku: "PH-RC-BOT", name: "Twin-Propeller RC Boat Hull & Rudder Kit", partType: "RC Boat Hull", requiredSpecs: "Waterproof ABS hull, shaft + prop + rudder", budgetBand: "₹800-₹1,500", categoryId: "motors", tags: ["rc-car", "boat"] },
  { id: "rc-hovercraft-kit", sku: "PH-RC-HVR", name: "Foam Skirt RC Hovercraft Base Kit", partType: "Hovercraft Base", requiredSpecs: "Lift fan mount, thrust mount, nylon skirt", budgetBand: "₹600-₹1,100", categoryId: "motors", tags: ["rc-car", "hovercraft"] },
  // Bionic Hand / Arm / Walker Placeholders
  { id: "flex-sensor-5pk", sku: "PH-SNS-FLX5", name: "2.2-inch Flex Sensor Pack (5 pcs) + Glove", partType: "Flex Sensors & Glove", requiredSpecs: "5x variable resistance flex sensors + glove", budgetBand: "₹1,500-₹2,500", categoryId: "sensors", tags: ["bionic", "hand", "flex"] },
  { id: "hand-3d-printed-frame", sku: "PH-HND-3D", name: "3D-Printed Articulated Robotic Hand Frame", partType: "Robotic Hand Frame", requiredSpecs: "5 articulated fingers, tendon fishing line", budgetBand: "₹900-₹1,600", categoryId: "motors", tags: ["bionic", "hand", "robotic-hand"] },
  { id: "emg-muscle-sensor", sku: "PH-SNS-EMG", name: "Educational Surface EMG Muscle Sensor Module", partType: "EMG Muscle Sensor", requiredSpecs: "3.3V-5V analog output, disposable snap electrodes", budgetBand: "₹1,200-₹2,200", categoryId: "sensors", tags: ["bionic", "hand", "emg"] },
  { id: "arm-4dof-acrylic", sku: "PH-ARM-4DOF", name: "4-DOF Desktop Robotic Arm Frame Kit", partType: "4-DOF Arm Frame", requiredSpecs: "Laser-cut acrylic links, SG90/MG90S mounts", budgetBand: "₹450-₹850", categoryId: "motors", tags: ["robotic-arm", "4dof"] },
  { id: "arm-6dof-metal", sku: "PH-ARM-6DOF", name: "6-DOF Aluminum Alloy Robotic Arm Frame", partType: "6-DOF Metal Arm Frame", requiredSpecs: "Anodized aluminum brackets, MG995 mounts, claw", budgetBand: "₹1,800-₹3,000", categoryId: "motors", tags: ["robotic-arm", "6dof"] },
  { id: "hydraulic-syringe-arm", sku: "PH-ARM-HYD", name: "Hydraulic Syringe-Driven Learning Arm Kit", partType: "Hydraulic Arm Kit", requiredSpecs: "Wooden/acrylic links, 8x syringes, silicone tubing", budgetBand: "₹400-₹750", categoryId: "motors", tags: ["robotic-arm", "hydraulic", "no-soldering"] },
  { id: "conveyor-belt-mini", sku: "PH-CNV-MINI", name: "Mini Tabletop Conveyor Belt Module", partType: "Mini Conveyor Belt", requiredSpecs: "12V DC gear motor, 300mm belt, IR trigger", budgetBand: "₹1,200-₹2,000", categoryId: "motors", tags: ["robotic-arm", "conveyor"] },
  { id: "hexapod-frame-kit", sku: "PH-WLK-HEX", name: "6-Legged Hexapod / Spider Robot Frame", partType: "Hexapod Frame", requiredSpecs: "18-DOF or 12-DOF servo brackets", budgetBand: "₹1,400-₹2,500", categoryId: "motors", tags: ["robot", "hexapod", "spider"] },
  { id: "quadruped-dog-frame", sku: "PH-WLK-DOG", name: "Quadruped Robot Dog 3D/Laser Frame", partType: "Quadruped Frame", requiredSpecs: "12-DOF leg linkage, ESP32/servo tray", budgetBand: "₹1,200-₹2,200", categoryId: "motors", tags: ["robot", "quadruped", "robot-dog"] },
  { id: "cnc-plotter-frame", sku: "PH-CNC-PLT", name: "Desktop Pen Plotter / Mini CNC Frame", partType: "Plotter Frame", requiredSpecs: "2-axis linear rails, NEMA17 mounts, pen lift", budgetBand: "₹1,600-₹2,800", categoryId: "motors", tags: ["robot", "plotter", "cnc"] },
  // Solar Placeholders
  { id: "solar-panel-6v-2w", sku: "PH-SOL-6V2W", name: "6V 2W Mini Polycrystalline Solar Panel", partType: "Solar Panel 6V 2W", requiredSpecs: "6V open-circuit ~7.2V, 330mA, epoxy coated", budgetBand: "₹120-₹220", categoryId: "power-batteries", tags: ["solar", "panel"] },
  { id: "solar-panel-12v-10w", sku: "PH-SOL-12V10W", name: "12V 10W Monocrystalline Solar Panel", partType: "Solar Panel 12V 10W", requiredSpecs: "12V nominal, 18V Vmp, aluminum frame", budgetBand: "₹550-₹900", categoryId: "power-batteries", tags: ["solar", "panel"] },
  { id: "solar-panel-12v-20w", sku: "PH-SOL-12V20W", name: "12V 20W Monocrystalline Solar Panel", partType: "Solar Panel 12V 20W", requiredSpecs: "12V nominal, 18V Vmp, aluminum frame", budgetBand: "₹950-₹1,500", categoryId: "power-batteries", tags: ["solar", "panel"] },
  { id: "solar-charge-ctrl-10a", sku: "PH-SOL-PWM10", name: "12V/24V 10A PWM Solar Charge Controller", partType: "Solar Charge Controller", requiredSpecs: "LCD status, dual USB 5V, 12V load output", budgetBand: "₹350-₹600", categoryId: "power-batteries", tags: ["solar", "controller"] },
  { id: "solar-water-pump-12v", sku: "PH-PMP-12V", name: "12V DC Submersible Mini Water Pump", partType: "12V Water Pump", requiredSpecs: "6-12V DC, 240L/h, brushless", budgetBand: "₹220-₹400", categoryId: "motors", tags: ["solar", "pump", "irrigation"] },
  { id: "wind-turbine-mini-gen", sku: "PH-WND-GEN", name: "Mini DC Wind Turbine Generator + Blades", partType: "Mini Wind Generator", requiredSpecs: "3V-12V DC output, 3-blade rotor", budgetBand: "₹250-₹450", categoryId: "power-batteries", tags: ["solar", "wind", "hybrid"] },
  // IoT, Sensors, Vision, Electronics Placeholders
  { id: "rfid-rc522-module", sku: "PH-SNS-RFID", name: "RC522 13.56MHz RFID Reader + 2 Tags", partType: "RFID Reader Module", requiredSpecs: "3.3V SPI, MIFARE S50 card + keyfob", budgetBand: "₹110-₹190", categoryId: "sensors", tags: ["rfid", "attendance", "door-lock"], wirelessBands: ["13.56MHz"] },
  { id: "keypad-4x4-membrane", sku: "PH-INP-KP44", name: "4x4 Matrix Membrane Keypad", partType: "4x4 Keypad", requiredSpecs: "8-pin header, adhesive back", budgetBand: "₹55-₹100", categoryId: "sensors", tags: ["keypad", "door-lock"] },
  { id: "fingerprint-r307", sku: "PH-SNS-FP307", name: "R307 Optical Fingerprint Sensor Module", partType: "Fingerprint Sensor", requiredSpecs: "UART TTL 3.3V/5V, 1000 templates", budgetBand: "₹650-₹1,100", categoryId: "sensors", tags: ["fingerprint", "door-lock"] },
  { id: "soil-moisture-cap", sku: "PH-SNS-SOIL", name: "Capacitive Soil Moisture Sensor v1.2", partType: "Soil Moisture Sensor", requiredSpecs: "3.3V-5V analog, corrosion-resistant", budgetBand: "₹70-₹130", categoryId: "sensors", tags: ["soil", "irrigation", "agriculture"] },
  { id: "relay-2ch-5v", sku: "PH-RLY-2CH5V", name: "2-Channel 5V Opto-Isolated Relay Module", partType: "2-Ch Relay Module", requiredSpecs: "5V trigger, opto-isolated, low-voltage demo load", budgetBand: "₹110-₹190", categoryId: "passive", tags: ["relay", "home-automation"] },
  { id: "gsm-sim800l", sku: "PH-COM-SIM800", name: "SIM800L GSM/GPRS Quad-Band Module", partType: "GSM Module", requiredSpecs: "3.7V-4.2V supply, UART, PCB antenna", budgetBand: "₹350-₹580", categoryId: "communication", tags: ["gsm", "sms", "gps-tracker"], wirelessBands: ["GSM"] },
  { id: "lora-sx1278-433", sku: "PH-COM-LORA", name: "SX1278 LoRa 433MHz Transceiver Module", partType: "LoRa Module", requiredSpecs: "3.3V SPI, 433MHz (India ISM band)", budgetBand: "₹320-₹550", categoryId: "communication", tags: ["lora", "iot"], wirelessBands: ["433MHz"] },
  { id: "oled-096-i2c", sku: "PH-DSP-OLED", name: "0.96-inch I2C OLED Display (128x64)", partType: "OLED Display", requiredSpecs: "SSD1306, 3.3V-5V, I2C", budgetBand: "₹160-₹260", categoryId: "sensors", tags: ["display", "oled"] },
  { id: "lcd-1602-i2c", sku: "PH-DSP-LCD16", name: "16x2 Character LCD with I2C Backpack", partType: "16x2 I2C LCD", requiredSpecs: "5V I2C PCF8574, blue/green backlight", budgetBand: "₹140-₹230", categoryId: "sensors", tags: ["display", "lcd"] },
  { id: "led-matrix-max7219", sku: "PH-DSP-MAT8", name: "8x8 Dot Matrix Display (MAX7219)", partType: "LED Matrix Display", requiredSpecs: "5V SPI, daisy-chainable", budgetBand: "₹110-₹190", categoryId: "sensors", tags: ["display", "matrix"] },
  { id: "pir-hc-sr501", sku: "PH-SNS-PIR", name: "HC-SR501 PIR Motion Sensor", partType: "PIR Motion Sensor", requiredSpecs: "4.5V-20V, 3.3V digital output", budgetBand: "₹75-₹130", categoryId: "sensors", tags: ["pir", "security", "motion"] },
  { id: "esp32-cam-ov2640", sku: "PH-MCU-CAM", name: "ESP32-CAM Wi-Fi + OV2640 Camera Module", partType: "ESP32-CAM", requiredSpecs: "OV2640 2MP, microSD slot, 5V", budgetBand: "₹480-₹780", categoryId: "microcontrollers", tags: ["esp32-cam", "camera", "ai-vision"], wirelessBands: ["2.4GHz Wi-Fi", "BLE"] },
  { id: "rpi-4b-4gb", sku: "PH-MCU-RPI4", name: "Raspberry Pi 4 Model B (4GB RAM)", partType: "Raspberry Pi 4B", requiredSpecs: "Quad-core ARM, dual-band Wi-Fi, 5V 3A USB-C", budgetBand: "₹5,200-₹6,800", categoryId: "microcontrollers", tags: ["raspberry-pi", "ai-vision"], wirelessBands: ["2.4GHz/5GHz Wi-Fi", "BLE"] },
  { id: "max30102-pulse", sku: "PH-SNS-MAX30", name: "MAX30102 Optical Pulse & SpO2 Learning Sensor", partType: "Pulse/SpO2 Sensor", requiredSpecs: "3.3V-5V I2C, educational bio-sensing", budgetBand: "₹180-₹320", categoryId: "sensors", tags: ["health", "heart-rate", "spo2"] },
  { id: "rain-water-sensor", sku: "PH-SNS-RAIN", name: "Raindrop & Water Level Detection Module", partType: "Rain/Water Sensor", requiredSpecs: "3.3V-5V analog + digital comparator", budgetBand: "₹45-₹85", categoryId: "sensors", tags: ["rain", "water-level", "weather"] },
  { id: "water-flow-yfs201", sku: "PH-SNS-FLOW", name: "YF-S201 Hall-Effect Water Flow Sensor", partType: "Water Flow Sensor", requiredSpecs: "5V pulse output, 1-30 L/min", budgetBand: "₹240-₹380", categoryId: "sensors", tags: ["water-flow", "iot"] },
  { id: "555-timer-pack", sku: "PH-IC-555PK", name: "NE555 Timer IC + Resistors/Capacitors/LEDs Pack", partType: "Basic Electronics Pack", requiredSpecs: "5x NE555, assorted R/C, 20 LEDs, buzzer", budgetBand: "₹120-₹220", categoryId: "passive", tags: ["555", "basic-electronics", "no-soldering"] },
  { id: "ldr-buzzer-pack", sku: "PH-SNS-LDRBZ", name: "LDR Photoresistor + Active Buzzer + Potentiometer Pack", partType: "Sensor Basics Pack", requiredSpecs: "5x LDR, 2x 5V buzzer, 2x 10k pot", budgetBand: "₹80-₹150", categoryId: "sensors", tags: ["ldr", "buzzer", "basic-electronics"] },
  { id: "water-pump-5v", sku: "PH-PMP-5V", name: "5V Mini Submersible Water Pump + Tubing", partType: "5V Water Pump", requiredSpecs: "3V-6V DC, 100L/h, 50cm vinyl tube", budgetBand: "₹90-₹160", categoryId: "motors", tags: ["pump", "irrigation", "fire-fighting"] },
];

function item(
  product_id: string,
  quantity = 1,
  role = "extras",
  is_optional = false,
  is_swappable = false,
  swap_group: string | null = null
): Omit<KitItem, "kit_id" | "products"> {
  return {
    id: `${product_id}-${role}`,
    product_id,
    quantity,
    role,
    is_optional,
    is_swappable,
    swap_group,
  };
}

interface KitBlueprint {
  slug: string;
  name: string;
  family: string;
  projectType: string;
  sizeClass: "micro" | "small" | "medium" | "large" | "any";
  tier: "basic" | "standard" | "pro";
  level: "beginner" | "intermediate" | "advanced";
  difficulty: string;
  solderingRequired: boolean;
  buildType: "diy" | "no-soldering" | "plug-and-play-parts";
  platform: string;
  powerSource: string;
  connectivity: string[];
  estimatedBuildTime: string;
  suitabilityTags: string[];
  branchTags: string[];
  tags: string[];
  description: string;
  learningOutcomes: string[];
  safetyNotes: string;
  legalNotes?: string[];
  includedChecklist: string[];
  notIncludedChecklist: string[];
  designGoals?: string[];
  buildableModels?: string[];
  scaleClass?: string;
  driveType?: "2WD" | "4WD";
  terrain?: string;
  completionLevel?: string;
  items: Omit<KitItem, "kit_id" | "products">[];
}

function buildCatalogue(): KitBlueprint[] {
  const kits: KitBlueprint[] = [];

  // =========================================================================
  // 6A. DRONE KITS (24 variants across 8 families x Basic/Standard/Pro)
  // =========================================================================
  const droneFamilies = [
    {
      family: "micro-whoop",
      label: "Micro Indoor Whoop",
      sizeClass: "micro" as const,
      frame: "whoop-frame-65mm",
      motors: "bldc-whoop-motor-4pk",
      props: "propellers-5in-4pk",
      level: "beginner" as const,
      diff: "2/5",
      solder: false,
      buildType: "plug-and-play-parts" as const,
      goals: ["Built for indoor agility", "Ducted prop guards"],
      suitability: ["Hobbyist", "Mini project"],
    },
    {
      family: "cinewhoop-ducted",
      label: "Ducted Cinewhoop 3-Inch",
      sizeClass: "small" as const,
      frame: "cinewhoop-frame-3in",
      motors: "bldc-2207-motor-4pk",
      props: "propellers-5in-4pk",
      level: "intermediate" as const,
      diff: "3/5",
      solder: true,
      buildType: "diy" as const,
      goals: ["Built for close-range video", "Ducted safety"],
      suitability: ["Hobbyist", "Major / final-year project"],
    },
    {
      family: "efficient-3in",
      label: "3-Inch Efficient Cruiser",
      sizeClass: "small" as const,
      frame: "frame-3in-efficient",
      motors: "bldc-whoop-motor-4pk",
      props: "propellers-5in-4pk",
      level: "beginner" as const,
      diff: "2/5",
      solder: true,
      buildType: "diy" as const,
      goals: ["Built for lightweight efficiency"],
      suitability: ["Hobbyist", "Mini project"],
    },
    {
      family: "freestyle-5in",
      label: "5-Inch Freestyle Quad",
      sizeClass: "medium" as const,
      frame: "frame-5in-freestyle",
      motors: "bldc-2207-motor-4pk",
      props: "propellers-5in-4pk",
      level: "intermediate" as const,
      diff: "3/5",
      solder: true,
      buildType: "diy" as const,
      goals: ["Built for freestyle & durability"],
      suitability: ["Hobbyist", "Major / final-year project"],
    },
    {
      family: "longrange-7in",
      label: "7-Inch Long-Range Explorer",
      sizeClass: "large" as const,
      frame: "frame-7in-longrange",
      motors: "bldc-2207-motor-4pk",
      props: "1045-propellers-set",
      level: "advanced" as const,
      diff: "4/5",
      solder: true,
      buildType: "diy" as const,
      goals: ["Built for endurance & GPS return"],
      suitability: ["Major / final-year project", "Hobbyist"],
    },
    {
      family: "aerial-450mm",
      label: "450mm Aerial Photo Quad",
      sizeClass: "medium" as const,
      frame: "f450-quadcopter-frame",
      motors: "a2212-1000kv-bldc",
      props: "1045-propellers-set",
      level: "intermediate" as const,
      diff: "3/5",
      solder: true,
      buildType: "diy" as const,
      goals: ["Stable aerial learning platform"],
      suitability: ["Major / final-year project", "Diploma", "Hobbyist"],
    },
    {
      family: "heavylift-8in",
      label: "8-Inch Heavy-Lift Quad",
      sizeClass: "large" as const,
      frame: "frame-8in-heavylift",
      motors: "a2212-1000kv-bldc",
      props: "1045-propellers-set",
      level: "advanced" as const,
      diff: "5/5",
      solder: true,
      buildType: "diy" as const,
      goals: ["Built for heavy payload research"],
      suitability: ["Major / final-year project"],
    },
    {
      family: "stem-programmable-drone",
      label: "STEM Programmable Drone",
      sizeClass: "micro" as const,
      frame: "whoop-frame-65mm",
      motors: "bldc-whoop-motor-4pk",
      props: "propellers-5in-4pk",
      level: "beginner" as const,
      diff: "2/5",
      solder: false,
      buildType: "no-soldering" as const,
      goals: ["Programmable flight controller for STEM"],
      suitability: ["Mini project", "Science exhibition (supervised)", "Diploma"],
    },
  ];

  for (const df of droneFamilies) {
    const tiers: ("basic" | "standard" | "pro")[] =
      df.family === "heavylift-8in" ? ["pro"] : ["basic", "standard", "pro"];
    for (const tier of tiers) {
      const tierLabel = tier.charAt(0).toUpperCase() + tier.slice(1);
      const isF450 = df.frame === "f450-quadcopter-frame";
      const items: Omit<KitItem, "kit_id" | "products">[] = [
        item(df.frame, 1, "frame", false),
        item(df.motors, isF450 || df.motors === "a2212-1000kv-bldc" ? 4 : 1, "motion", false),
        ...(isF450
          ? [item("30a-bldc-esc-bec", 4, "power", false)]
          : [item("esc-4in1-45a", 1, "power", false)]),
        item("fc-f4-aio", 1, "brain", false),
        item(df.props, 1, "extras", false),
        item("3s-2200mah-lipo-xt60", 1, "power", false),
        item("xt60-connector-pair", 1, "extras", false),
        item("lipo-balance-charger", 1, "power", tier === "basic"),
      ];
      if (tier === "standard" || tier === "pro") {
        items.push(item("rc-radio-tx-rx-24g", 1, "communication", false));
        items.push(item("fpv-camera-vtx-combo", 1, "sensing", false));
      }
      if (tier === "pro") {
        items.push(item("neo6m-gps-module", 1, "sensing", false));
        items.push(item("fpv-goggles-box", 1, "extras", true));
        items.push(item("payload-drop-servo-kit", 1, "extras", true));
      }

      kits.push({
        slug: `innovativeyou-${df.family}-${tier}`,
        name: `InnovativeyoU ${df.label} (${tierLabel})`,
        family: df.family,
        projectType: "drone",
        sizeClass: df.sizeClass,
        tier,
        level: df.level,
        difficulty: df.diff,
        solderingRequired: df.solder,
        buildType: df.buildType,
        platform: df.family === "stem-programmable-drone" ? "ESP32" : "Betaflight/INAV",
        powerSource: "battery",
        connectivity: tier === "basic" ? ["none"] : ["2.4GHz", "GPS"],
        estimatedBuildTime: df.solder ? "4-6 hours" : "1-2 hours",
        suitabilityTags: df.suitability,
        branchTags: ["ECE", "EEE", "Mechatronics"],
        tags: ["drone", "quadcopter", df.family, tier, df.sizeClass],
        description: `Complete ${df.label} (${tierLabel} tier) DIY drone kit built from separately sourced components. Includes frame, propulsion, flight controller, and power essentials.`,
        learningOutcomes: [
          "Multirotor aerodynamics & PID flight tuning",
          "BLDC motor & ESC calibration",
          "LiPo battery safety & power distribution",
        ],
        safetyNotes: "LiPo battery safety: never over-discharge below 3.3V/cell, charge in a fire-safe bag, remove propellers during bench testing.",
        legalNotes: [
          "Sourced as separate DIY components (importForm: components).",
          "Check current DGCA Digital Sky rules, UIN registration, and no-fly zones before outdoor flight.",
        ],
        includedChecklist: [
          "Airframe & hardware",
          "4x Motors + ESC / 4-in-1 stack",
          "Flight controller & propellers",
          "3S LiPo battery & XT60 leads",
          ...(tier !== "basic" ? ["2.4GHz Radio TX/RX", "FPV Camera & VTX"] : []),
          ...(tier === "pro" ? ["GPS module"] : []),
        ],
        notIncludedChecklist: [
          ...(tier === "basic" ? ["2.4GHz Radio TX/RX", "FPV Goggles", "LiPo Balance Charger (optional)"] : []),
          ...(tier === "standard" ? ["FPV Goggles"] : []),
          "Soldering iron & solder wire (if soldering required)",
          "AA batteries for radio transmitter",
        ],
        designGoals: df.goals,
        items,
      });
    }
  }

  // =========================================================================
  // 6B. RC CARS & VEHICLES (28 kits across generic styles)
  // =========================================================================
  const rcFamilies = [
    { family: "formula-open-wheel", label: "Formula-Style Open-Wheel Racer", chassis: "rc-formula-chassis", scale: "1/10", drive: "2WD" as const, terrain: "on-road", tags: ["formula-style", "open-wheel", "racer"] },
    { family: "stealth-armored-car", label: "Stealth Armored RC Car", chassis: "rc-armored-chassis", scale: "1/12", drive: "4WD" as const, terrain: "all-terrain", tags: ["stealth armored", "armored"] },
    { family: "offroad-buggy", label: "Off-Road Buggy", chassis: "rc-buggy-4wd-chassis", scale: "1/10", drive: "4WD" as const, terrain: "off-road", tags: ["buggy", "off-road"] },
    { family: "truggy-racer", label: "All-Terrain Truggy", chassis: "rc-buggy-4wd-chassis", scale: "1/10", drive: "4WD" as const, terrain: "all-terrain", tags: ["truggy"] },
    { family: "stadium-truck", label: "Short-Course Stadium Truck", chassis: "rc-buggy-4wd-chassis", scale: "1/10", drive: "2WD" as const, terrain: "off-road", tags: ["short-course", "stadium truck"] },
    { family: "monster-truck", label: "4WD Monster Truck", chassis: "rc-crawler-4wd-chassis", scale: "1/8", drive: "4WD" as const, terrain: "off-road", tags: ["monster truck"] },
    { family: "rock-crawler", label: "High-Torque Rock Crawler", chassis: "rc-crawler-4wd-chassis", scale: "1/10", drive: "4WD" as const, terrain: "crawling", tags: ["crawler", "rock crawler"] },
    { family: "drift-racer", label: "On-Road Drift Racer", chassis: "rc-drift-chassis", scale: "1/10", drive: "4WD" as const, terrain: "on-road", tags: ["drift", "on-road"] },
    { family: "rally-car", label: "All-Terrain Rally Car", chassis: "rc-drift-chassis", scale: "1/12", drive: "4WD" as const, terrain: "all-terrain", tags: ["rally"] },
    { family: "tracked-tank", label: "Tracked Tank-Style Vehicle", chassis: "rc-tank-tracked-chassis", scale: "1/16", drive: "2WD" as const, terrain: "all-terrain", tags: ["tank", "tracked"] },
    { family: "rc-boat", label: "Twin-Prop RC Boat", chassis: "rc-boat-hull-kit", scale: "1/18", drive: "2WD" as const, terrain: "water", tags: ["rc boat", "boat"] },
    { family: "rc-hovercraft", label: "Skirted RC Hovercraft", chassis: "rc-hovercraft-kit", scale: "1/16", drive: "2WD" as const, terrain: "all-terrain", tags: ["hovercraft"] },
    { family: "bluetooth-rc-car", label: "Bluetooth Smartphone RC Car", chassis: "2wd-robot-chassis-kit", scale: "1/18", drive: "2WD" as const, terrain: "on-road", tags: ["bluetooth car", "smartphone"] },
    { family: "wifi-rc-car", label: "Wi-Fi ESP32 Smartphone Car", chassis: "2wd-robot-chassis-kit", scale: "1/18", drive: "2WD" as const, terrain: "on-road", tags: ["wifi car", "esp32"] },
  ];

  for (const rc of rcFamilies) {
    for (const tier of ["basic", "pro"] as const) {
      const tierLabel = tier === "basic" ? "Basic" : "Pro";
      const isBt = rc.family === "bluetooth-rc-car";
      const isWifi = rc.family === "wifi-rc-car";
      const is2wd = rc.chassis === "2wd-robot-chassis-kit";

      const items: Omit<KitItem, "kit_id" | "products">[] = [
        item(rc.chassis, 1, "frame", false),
        item(isWifi ? "esp32-devkit-v1" : "arduino-uno-r3", 1, "brain", false, true, "mcu"),
        item("l298n-motor-driver", 1, "motion", false, true, "driver"),
        ...(is2wd ? [] : [item("bo-geared-motor-150rpm", 2, "motion", false)]),
        item("18650-liion-2600mah", 2, "power", false),
        item("2s-18650-battery-holder", 1, "power", false),
        item("jumper-wire-combo-120", 1, "extras", false),
        ...(isBt ? [item("hc05-bluetooth-module", 1, "communication", false)] : []),
        ...(!isBt && !isWifi ? [item("rc-radio-tx-rx-24g", 1, "communication", false)] : []),
        ...(tier === "pro" ? [item("hc-sr04-ultrasonic-sensor", 1, "sensing", false), item("sg90-micro-servo", 1, "motion", false)] : []),
      ];

      kits.push({
        slug: `innovativeyou-${rc.family}-${tier}`,
        name: `InnovativeyoU ${rc.label} (${tierLabel})`,
        family: rc.family,
        projectType: "rc-car",
        sizeClass: rc.scale === "1/18" ? "small" : "medium",
        tier,
        level: tier === "basic" ? "beginner" : "intermediate",
        difficulty: tier === "basic" ? "2/5" : "3/5",
        solderingRequired: false,
        buildType: "assemble-yourself" as unknown as "diy",
        platform: isWifi ? "ESP32" : "Arduino",
        powerSource: "battery",
        connectivity: isBt ? ["Bluetooth"] : isWifi ? ["Wi-Fi"] : ["2.4GHz"],
        estimatedBuildTime: "2-3 hours",
        suitabilityTags: ["Hobbyist", "Mini project", "Science exhibition (supervised)"],
        branchTags: ["Mechatronics", "ECE", "Mechanical"],
        tags: ["rc-car", "rc car", rc.family, ...rc.tags, tier],
        description: `Generic ${rc.label} (${rc.scale} scale, ${rc.drive}, ${rc.terrain}). Assemble-yourself chassis with electronics and motor driver.`,
        learningOutcomes: ["DC motor H-bridge control", "Wireless RC telemetry", "Chassis & suspension mechanics"],
        safetyNotes: "Use 18650 cells in protected holders only; check polarity before powering.",
        includedChecklist: ["Chassis & wheels/hull", "MCU + Motor driver", "Battery holder & 18650 cells", "Jumper wires"],
        notIncludedChecklist: ["18650 external charger", "AA batteries for RC transmitter (if applicable)"],
        scaleClass: rc.scale,
        driveType: rc.drive,
        terrain: rc.terrain,
        completionLevel: tier === "pro" ? "ready-to-assemble-with-battery" : "assemble-yourself-with-electronics",
        items,
      });
    }
  }

  // =========================================================================
  // 6C. ROBOTS, ROBOTIC ARMS & BIONIC HANDS (35 kits)
  // =========================================================================
  // 5 Bionic / Robotic Hand variants
  const handVariants = [
    { slug: "innovativeyou-bionic-hand-glove-wired", name: "InnovativeyoU Glove-Controlled Servo Bionic Hand (Basic)", tier: "basic" as const, level: "beginner" as const, solder: true, conn: ["none"], extra: [item("flex-sensor-5pk", 1, "sensing", false), item("arduino-uno-r3", 1, "brain", false)], desc: "Glove-controlled 5-finger servo hand using flex sensors and Arduino Uno. Educational robotics kit." },
    { slug: "innovativeyou-bionic-hand-arduino-nosolder", name: "InnovativeyoU Arduino Codeable 3D-Printed Hand (Standard)", tier: "standard" as const, level: "beginner" as const, solder: false, conn: ["none"], extra: [item("arduino-uno-r3", 1, "brain", false), item("830-point-breadboard", 1, "frame", false)], desc: "No-soldering Arduino-programmable articulated hand for gesture sequencing and servo kinematics." },
    { slug: "innovativeyou-bionic-hand-esp32-wireless", name: "InnovativeyoU ESP32 Wireless Glove & Bionic Hand (Standard)", tier: "standard" as const, level: "intermediate" as const, solder: false, conn: ["Wi-Fi", "Bluetooth"], extra: [item("esp32-devkit-v1", 2, "brain", false), item("flex-sensor-5pk", 1, "sensing", false)], desc: "Wireless ESP-NOW/Wi-Fi telemetry glove + 5-servo robotic hand." },
    { slug: "innovativeyou-bionic-hand-emg-advanced", name: "InnovativeyoU Muscle-Signal (EMG) Controlled Hand (Pro)", tier: "pro" as const, level: "advanced" as const, solder: false, conn: ["none"], extra: [item("arduino-uno-r3", 1, "brain", false), item("emg-muscle-sensor", 1, "sensing", false)], desc: "Surface EMG muscle-signal controlled educational robotic hand. Educational, not a medical device." },
    { slug: "innovativeyou-bionic-hand-module-pro", name: "InnovativeyoU Pre-Assembled Robotic Hand Module (Pro)", tier: "pro" as const, level: "intermediate" as const, solder: false, conn: ["none"], extra: [item("arduino-uno-r3", 1, "brain", false)], desc: "Pre-assembled 5-finger servo hand module ready for microcontroller integration." },
  ];

  for (const hv of handVariants) {
    kits.push({
      slug: hv.slug,
      name: hv.name,
      family: "bionic-hand",
      projectType: "hand",
      sizeClass: "medium",
      tier: hv.tier,
      level: hv.level,
      difficulty: hv.level === "beginner" ? "2/5" : hv.level === "intermediate" ? "3/5" : "4/5",
      solderingRequired: hv.solder,
      buildType: hv.solder ? "diy" : "no-soldering",
      platform: hv.conn.includes("Wi-Fi") ? "ESP32" : "Arduino",
      powerSource: "USB",
      connectivity: hv.conn,
      estimatedBuildTime: "3-5 hours",
      suitabilityTags: ["Major / final-year project", "Mini project", "Science exhibition (supervised)"],
      branchTags: ["Mechatronics", "ECE", "EEE"],
      tags: ["bionic hand", "robotic hand", "robot hand", "hand", hv.tier],
      description: hv.desc,
      learningOutcomes: ["Tendon-driven servo actuation", "Analog sensor calibration", "Human-machine interface basics"],
      safetyNotes: "Educational, not a medical device. For EMG variant, use only battery power during skin-electrode testing and never connect to mains.",
      legalNotes: ["Educational robotics & biomechanics kit, not a medical or prosthetic device."],
      includedChecklist: ["Articulated hand frame", "5x SG90 micro servos", "Controller & jumper wires"],
      notIncludedChecklist: ["5V 2A external servo power adapter (recommended for full-load grip)"],
      items: [
        item("hand-3d-printed-frame", 1, "frame", false),
        item("sg90-micro-servo", 5, "motion", false),
        item("jumper-wire-combo-120", 1, "extras", false),
        ...hv.extra,
      ],
    });
  }

  // Robotic Arms (6)
  const armSpecs = [
    { slug: "innovativeyou-robotic-arm-hydraulic", name: "InnovativeyoU Hydraulic Syringe Learning Arm (Basic)", tier: "basic" as const, level: "beginner" as const, solder: false, items: [item("hydraulic-syringe-arm", 1, "frame", false)], desc: "Solderless hydraulic syringe-driven robotic arm demonstrating Pascal's law and fluid mechanics." },
    { slug: "innovativeyou-robotic-arm-4dof-desktop", name: "InnovativeyoU 4-DOF Desktop Robotic Arm (Basic)", tier: "basic" as const, level: "beginner" as const, solder: false, items: [item("arm-4dof-acrylic", 1, "frame", false), item("arduino-uno-r3", 1, "brain", false), item("sg90-micro-servo", 4, "motion", false), item("jumper-wire-combo-120", 1, "extras", false)], desc: "4-DOF desktop servo arm with Arduino Uno and breadboard control." },
    { slug: "innovativeyou-robotic-arm-6dof-metal", name: "InnovativeyoU 6-DOF Metal Robotic Arm (Pro)", tier: "pro" as const, level: "advanced" as const, solder: false, items: [item("arm-6dof-metal", 1, "frame", false), item("arduino-uno-r3", 1, "brain", false), item("mg995-metal-servo", 6, "motion", false), item("lm2596-buck-converter", 1, "power", false)], desc: "Heavy-duty 6-DOF aluminum robotic arm with MG995 metal-gear servos." },
    { slug: "innovativeyou-robotic-arm-app-controlled", name: "InnovativeyoU App-Controlled 4-DOF Robotic Arm (Standard)", tier: "standard" as const, level: "intermediate" as const, solder: false, items: [item("arm-4dof-acrylic", 1, "frame", false), item("esp32-devkit-v1", 1, "brain", false), item("sg90-micro-servo", 4, "motion", false)], desc: "Wi-Fi/Bluetooth smartphone-controlled 4-DOF desktop robotic arm." },
    { slug: "innovativeyou-robotic-arm-conveyor-pickplace", name: "InnovativeyoU Pick-and-Place Arm with Conveyor (Pro)", tier: "pro" as const, level: "advanced" as const, solder: false, items: [item("arm-4dof-acrylic", 1, "frame", false), item("conveyor-belt-mini", 1, "extras", false), item("arduino-uno-r3", 1, "brain", false), item("sg90-micro-servo", 4, "motion", false), item("ir-obstacle-sensor", 1, "sensing", false)], desc: "Automated pick-and-place tabletop cell with IR-triggered mini conveyor belt." },
    { slug: "innovativeyou-tank-with-arm-hybrid", name: "InnovativeyoU Tracked Tank with Robotic Arm (Pro)", tier: "pro" as const, level: "intermediate" as const, solder: false, items: [item("rc-tank-tracked-chassis", 1, "frame", false), item("arm-4dof-acrylic", 1, "frame", false), item("arduino-uno-r3", 1, "brain", false), item("l298n-motor-driver", 1, "motion", false), item("sg90-micro-servo", 4, "motion", false)], desc: "Mobile tracked rover combined with a 4-DOF manipulator arm." },
  ];

  for (const arm of armSpecs) {
    kits.push({
      slug: arm.slug,
      name: arm.name,
      family: "robotic-arm",
      projectType: "arm",
      sizeClass: "medium",
      tier: arm.tier,
      level: arm.level,
      difficulty: arm.level === "beginner" ? "1/5" : arm.level === "intermediate" ? "3/5" : "4/5",
      solderingRequired: arm.solder,
      buildType: "no-soldering",
      platform: arm.slug.includes("app") ? "ESP32" : arm.slug.includes("hydraulic") ? "Mechanical" : "Arduino",
      powerSource: arm.slug.includes("hydraulic") ? "Manual" : "USB",
      connectivity: arm.slug.includes("app") ? ["Wi-Fi", "Bluetooth"] : ["none"],
      estimatedBuildTime: "2-4 hours",
      suitabilityTags: ["Mini project", "Major / final-year project", "Diploma"],
      branchTags: ["Mechatronics", "Mechanical", "ECE"],
      tags: ["robotic arm", "robot arm", "arm", arm.tier],
      description: arm.desc,
      learningOutcomes: ["Inverse kinematics basics", "Multi-servo PWM sequencing", "Pick-and-place automation"],
      safetyNotes: "Keep fingers clear of moving metal gear joints during calibration.",
      includedChecklist: ["Arm frame/links", "Actuators/syringes", "Controller & wiring"],
      notIncludedChecklist: ["External 5V 3A power supply for 6-DOF servo load"],
      items: arm.items,
    });
  }

  // Mobile Robots, Walkers, Multi-build, Makers' & AI Robots (24 more)
  const mobileRobots = [
    { slug: "innovativeyou-obstacle-avoiding-robot-basic", name: "InnovativeyoU Obstacle-Avoiding Robot Car (Basic)", family: "obstacle-robot", tags: ["obstacle avoiding", "hc-sr04", "robot"], extra: [item("hc-sr04-ultrasonic-sensor", 1, "sensing", false), item("sg90-micro-servo", 1, "motion", false)] },
    { slug: "innovativeyou-line-follower-robot-basic", name: "InnovativeyoU Line-Following Robot Car (Basic)", family: "line-follower", tags: ["line follower", "ir", "robot"], extra: [item("ir-obstacle-sensor", 2, "sensing", false)] },
    { slug: "innovativeyou-line-follower-pid-pro", name: "InnovativeyoU PID High-Speed Line Follower (Pro)", family: "line-follower", tags: ["line follower", "pid", "robot"], extra: [item("ir-obstacle-sensor", 4, "sensing", false), item("tb6612fng-motor-driver", 1, "motion", false)] },
    { slug: "innovativeyou-self-balancing-robot-pro", name: "InnovativeyoU Self-Balancing Two-Wheel Robot (Pro)", family: "self-balancing", tags: ["self balancing", "mpu6050", "pid", "robot"], extra: [item("mpu6050-6axis-imu", 1, "sensing", false), item("tb6612fng-motor-driver", 1, "motion", false)] },
    { slug: "innovativeyou-maze-solver-robot", name: "InnovativeyoU Autonomous Maze-Solver Robot (Standard)", family: "maze-solver", tags: ["maze solver", "ultrasonic", "robot"], extra: [item("hc-sr04-ultrasonic-sensor", 2, "sensing", false), item("ir-obstacle-sensor", 2, "sensing", false)] },
    { slug: "innovativeyou-mini-sumo-robot", name: "InnovativeyoU Mini Sumo Competition Robot (Standard)", family: "sumo-robot", tags: ["sumo", "robot"], extra: [item("hc-sr04-ultrasonic-sensor", 1, "sensing", false), item("ir-obstacle-sensor", 2, "sensing", false)] },
    { slug: "innovativeyou-wall-following-robot", name: "InnovativeyoU Wall-Following Robot (Basic)", family: "wall-follower", tags: ["wall following", "robot"], extra: [item("hc-sr04-ultrasonic-sensor", 2, "sensing", false)] },
    { slug: "innovativeyou-light-following-robot", name: "InnovativeyoU Light-Following Photovore Robot (Basic)", family: "light-follower", tags: ["light following", "ldr", "robot"], extra: [item("ldr-buzzer-pack", 1, "sensing", false)] },
    { slug: "innovativeyou-fire-fighting-robot-demo", name: "InnovativeyoU Fire-Fighting Water Pump Demo Robot (Standard)", family: "fire-fighting-robot", tags: ["fire fighting", "pump", "robot"], extra: [item("ir-obstacle-sensor", 2, "sensing", false), item("water-pump-5v", 1, "motion", false)] },
    { slug: "innovativeyou-colour-sorting-robot", name: "InnovativeyoU Tabletop Colour-Sorting Robot (Standard)", family: "colour-sorter", tags: ["colour sorting", "servo", "robot"], extra: [item("sg90-micro-servo", 2, "motion", false), item("conveyor-belt-mini", 1, "extras", false)] },
    { slug: "innovativeyou-gesture-controlled-robot", name: "InnovativeyoU Gesture-Controlled Glove Robot (Pro)", family: "gesture-robot", tags: ["gesture", "mpu6050", "robot"], extra: [item("mpu6050-6axis-imu", 1, "sensing", false), item("nrf24l01-rf-module", 2, "communication", false)] },
    { slug: "innovativeyou-delivery-rover-cam", name: "InnovativeyoU 2-Wheel Camera Delivery Rover (Pro)", family: "delivery-rover", tags: ["delivery", "esp32-cam", "robot"], extra: [item("esp32-cam-ov2640", 1, "sensing", false)] },
  ];

  for (const mr of mobileRobots) {
    const isPro = mr.slug.includes("-pro");
    kits.push({
      slug: mr.slug,
      name: mr.name,
      family: mr.family,
      projectType: "robot",
      sizeClass: "small",
      tier: isPro ? "pro" : mr.slug.includes("-standard") ? "standard" : "basic",
      level: isPro ? "intermediate" : "beginner",
      difficulty: isPro ? "3/5" : "2/5",
      solderingRequired: false,
      buildType: "no-soldering",
      platform: "Arduino",
      powerSource: "battery",
      connectivity: mr.tags.includes("esp32-cam") ? ["Wi-Fi"] : mr.tags.includes("gesture") ? ["2.4GHz"] : ["none"],
      estimatedBuildTime: "2-3 hours",
      suitabilityTags: ["Mini project", "Science exhibition (supervised)", "Hobbyist"],
      branchTags: ["ECE", "Mechatronics", "CS/IoT"],
      tags: mr.tags,
      description: `Complete ${mr.name.replace("InnovativeyoU ", "")} kit with chassis, microcontroller, motor driver, sensors, and wiring.`,
      learningOutcomes: ["Sensor-driven autonomous navigation", "PWM motor speed control", "Closed-loop feedback"],
      safetyNotes: "Disconnect battery before reprogramming via USB.",
      includedChecklist: ["2WD Chassis & motors", "Arduino Uno R3", "Motor driver", "Sensors & jumper wires"],
      notIncludedChecklist: ["2x 18650 Li-Ion cells & charger (optional)"],
      items: [
        item("2wd-robot-chassis-kit", 1, "frame", false),
        item("arduino-uno-r3", 1, "brain", false, true, "mcu"),
        item("l298n-motor-driver", 1, "motion", false, true, "driver"),
        item("jumper-wire-combo-120", 1, "extras", false),
        ...mr.extra,
      ],
    });
  }

  // Walkers, Multi-build, Makers' & AI-Camera Robots (12)
  const specialRobots = [
    { slug: "innovativeyou-spider-hexapod-18dof", name: "InnovativeyoU Spider Hexapod Walker (Pro)", family: "hexapod", conn: ["none"], items: [item("hexapod-frame-kit", 1, "frame", false), item("arduino-uno-r3", 1, "brain", false), item("sg90-micro-servo", 12, "motion", false)], desc: "12-18 servo multi-legged spider/hexapod walking robot." },
    { slug: "innovativeyou-quadruped-robot-dog-esp32", name: "InnovativeyoU ESP32 Quadruped Robot Dog (Pro)", family: "robot-dog", conn: ["Wi-Fi", "Bluetooth"], items: [item("quadruped-dog-frame", 1, "frame", false), item("esp32-devkit-v1", 1, "brain", false), item("sg90-micro-servo", 8, "motion", false)], desc: "ESP32-powered quadruped robot dog with gait sequencing." },
    { slug: "innovativeyou-multi-build-4in1-robot", name: "InnovativeyoU 4-in-1 Multi-Build Robotics Kit (Standard)", family: "multi-build", conn: ["none"], models: ["Tracked Tank", "Self-Balancing Bot", "Three-Wheel Racer", "Obstacle Rover"], items: [item("rc-tank-tracked-chassis", 1, "frame", false), item("2wd-robot-chassis-kit", 1, "frame", false), item("arduino-uno-r3", 1, "brain", false), item("l298n-motor-driver", 1, "motion", false), item("mpu6050-6axis-imu", 1, "sensing", false), item("hc-sr04-ultrasonic-sensor", 1, "sensing", false)], desc: "One modular hardware set supporting 4 different robot builds." },
    { slug: "innovativeyou-desktop-pen-plotter", name: "InnovativeyoU Desktop Pen Plotter / Mini CNC (Standard)", family: "pen-plotter", conn: ["none"], items: [item("cnc-plotter-frame", 1, "frame", false), item("arduino-uno-r3", 1, "brain", false), item("a4988-stepper-driver", 2, "motion", false), item("sg90-micro-servo", 1, "motion", false)], desc: "2-axis G-code pen plotter and drawing robot." },
    { slug: "innovativeyou-camera-pantilt-tracker", name: "InnovativeyoU Camera Pan-Tilt Tracker (Basic)", family: "pan-tilt", conn: ["Wi-Fi"], items: [item("esp32-cam-ov2640", 1, "brain", false), item("sg90-micro-servo", 2, "motion", false), item("jumper-wire-combo-120", 1, "extras", false)], desc: "2-axis pan-tilt camera tracker with ESP32-CAM." },
    { slug: "innovativeyou-ai-vision-rover-rpi", name: "InnovativeyoU Raspberry Pi AI-Vision Rover (Pro)", family: "ai-vision-robot", conn: ["Wi-Fi", "Bluetooth"], items: [item("rpi-4b-4gb", 1, "brain", false), item("2wd-robot-chassis-kit", 1, "frame", false), item("l298n-motor-driver", 1, "motion", false), item("4ch-logic-level-shifter", 1, "passive", false)], desc: "Raspberry Pi 4B vision-capable rover for OpenCV & object tracking." },
  ];

  for (const sr of specialRobots) {
    kits.push({
      slug: sr.slug,
      name: sr.name,
      family: sr.family,
      projectType: "robot",
      sizeClass: "medium",
      tier: sr.slug.includes("-pro") ? "pro" : sr.slug.includes("-standard") ? "standard" : "basic",
      level: sr.slug.includes("-pro") ? "advanced" : "intermediate",
      difficulty: sr.slug.includes("-pro") ? "4/5" : "3/5",
      solderingRequired: false,
      buildType: "no-soldering",
      platform: sr.name.includes("ESP32") ? "ESP32" : sr.name.includes("Raspberry") ? "Raspberry Pi" : "Arduino",
      powerSource: "USB",
      connectivity: sr.conn,
      estimatedBuildTime: "4-6 hours",
      suitabilityTags: ["Major / final-year project", "Hobbyist"],
      branchTags: ["Mechatronics", "CS/IoT", "ECE"],
      tags: ["robot", sr.family],
      description: sr.desc,
      learningOutcomes: ["Multi-axis kinematics", "Gait/motion control", "Embedded systems integration"],
      safetyNotes: "Use adequate 5V current supply when driving 8+ servos.",
      includedChecklist: ["Frame & actuators", "Controller board", "Wiring harness"],
      notIncludedChecklist: ["High-current 5V bench/adapter supply"],
      buildableModels: sr.models,
      items: sr.items,
    });
  }

  // =========================================================================
  // 6D. SOLAR KITS (24 kits)
  // =========================================================================
  const solarFamilies = [
    { family: "solar-car", label: "Solar Racer Car", panel: "solar-panel-6v-2w", extra: [item("2wd-robot-chassis-kit", 1, "frame", false)], desc: "Educational solar-powered racer car." },
    { family: "solar-boat", label: "Solar Paddle Boat", panel: "solar-panel-6v-2w", extra: [item("rc-boat-hull-kit", 1, "frame", false)], desc: "Low-voltage solar boat demonstration model." },
    { family: "solar-tracker-single", label: "Single-Axis Solar Tracker", panel: "solar-panel-6v-2w", extra: [item("arduino-uno-r3", 1, "brain", false), item("sg90-micro-servo", 1, "motion", false), item("ldr-buzzer-pack", 1, "sensing", false)], desc: "Single-axis sun-tracking solar rig using LDR sensors and servo." },
    { family: "solar-tracker-dual", label: "Dual-Axis Solar Tracker", panel: "solar-panel-12v-10w", extra: [item("arduino-uno-r3", 1, "brain", false), item("sg90-micro-servo", 2, "motion", false), item("ldr-buzzer-pack", 1, "sensing", false), item("oled-096-i2c", 1, "sensing", false)], desc: "Dual-axis solar tracker with 4 LDRs, 2 servos, and OLED telemetry." },
    { family: "solar-garden-lamp", label: "Low-Voltage Solar Garden Lamp", panel: "solar-panel-6v-2w", extra: [item("ldr-buzzer-pack", 1, "sensing", false), item("tp4056-type-c-charger", 1, "power", false)], desc: "Low-voltage 5V educational dusk-to-dawn solar lamp." },
    { family: "solar-street-light", label: "Smart Solar Street Light Demo", panel: "solar-panel-12v-10w", extra: [item("arduino-uno-r3", 1, "brain", false), item("pir-hc-sr501", 1, "sensing", false), item("ldr-buzzer-pack", 1, "sensing", false)], desc: "Dusk-to-dawn + PIR motion dimming solar street light model." },
    { family: "solar-water-pump", label: "Solar Water Pump & Fountain", panel: "solar-panel-12v-10w", extra: [item("solar-water-pump-12v", 1, "motion", false)], desc: "Direct-drive 12V solar fountain and pump demo." },
    { family: "solar-smart-irrigation", label: "Solar Smart Drip Irrigation", panel: "solar-panel-12v-10w", extra: [item("arduino-uno-r3", 1, "brain", false), item("soil-moisture-cap", 1, "sensing", false), item("solar-water-pump-12v", 1, "motion", false), item("relay-2ch-5v", 1, "passive", false)], desc: "Automated solar-powered soil-moisture irrigation system." },
    { family: "solar-iot-node", label: "Solar IoT Weather & Sensor Node", panel: "solar-panel-6v-2w", extra: [item("esp32-devkit-v1", 1, "brain", false), item("bme280-environmental-sensor", 1, "sensing", false), item("tp4056-type-c-charger", 1, "power", false)], desc: "ESP32 deep-sleep solar environmental sensor node." },
    { family: "solar-charge-lab", label: "Solar Charge-Controller Learning Lab", panel: "solar-panel-12v-20w", extra: [item("solar-charge-ctrl-10a", 1, "power", false), item("digital-multimeter-basic", 1, "extras", false)], desc: "Hands-on PWM solar charge controller & angle-efficiency lab." },
    { family: "solar-wind-hybrid", label: "Solar + Wind Hybrid Mini Lab", panel: "solar-panel-6v-2w", extra: [item("wind-turbine-mini-gen", 1, "power", false), item("oled-096-i2c", 1, "sensing", false), item("arduino-uno-r3", 1, "brain", false)], desc: "Hybrid solar + wind energy harvesting educational kit." },
    { family: "solar-security-pir", label: "Solar PIR Security Light Demo", panel: "solar-panel-12v-10w", extra: [item("pir-hc-sr501", 1, "sensing", false), item("solar-charge-ctrl-10a", 1, "power", false)], desc: "Solar-charged low-voltage PIR motion security light." },
  ];

  for (const sf of solarFamilies) {
    for (const tier of ["basic", "pro"] as const) {
      kits.push({
        slug: `innovativeyou-${sf.family}-${tier}`,
        name: `InnovativeyoU ${sf.label} (${tier === "basic" ? "Basic" : "Pro"})`,
        family: sf.family,
        projectType: "solar",
        sizeClass: "medium",
        tier,
        level: tier === "basic" ? "beginner" : "intermediate",
        difficulty: tier === "basic" ? "2/5" : "3/5",
        solderingRequired: false,
        buildType: "no-soldering",
        platform: sf.family.includes("iot") ? "ESP32" : "Arduino",
        powerSource: "solar",
        connectivity: sf.family.includes("iot") ? ["Wi-Fi"] : ["none"],
        estimatedBuildTime: "2-4 hours",
        suitabilityTags: ["Science exhibition (supervised)", "Mini project", "Major / final-year project"],
        branchTags: ["EEE", "ECE", "Agriculture"],
        tags: ["solar", sf.family, tier],
        description: `${sf.desc} Output/runtime figures depend on sunlight irradiance and are not claimed without site verification.`,
        learningOutcomes: ["Photovoltaic I-V characteristics", "Solar energy storage & load matching"],
        safetyNotes: "Low-voltage DC educational kit only. Do not connect to 230V AC mains.",
        includedChecklist: ["Solar PV panel", "Controller/MCU & sensors", "Wiring & mounting hardware"],
        notIncludedChecklist: ["Battery (unless specified)", "Outdoor weatherproof enclosure"],
        items: [item(sf.panel, 1, "solar", false), item("jumper-wire-combo-120", 1, "extras", false), ...sf.extra],
      });
    }
  }

  // =========================================================================
  // 6E. STUDENT PROJECT KITS (50+ kits across IoT, Basic Electronics, Auto, Health, AI, Env, Starters)
  // =========================================================================
  const studentProjects = [
    // IoT & Automation
    { slug: "innovativeyou-smart-home-automation-lowv", name: "InnovativeyoU Smart Home Automation (Low-V Demo)", family: "home-automation", pt: "iot", conn: ["Wi-Fi"], items: [item("esp32-devkit-v1", 1, "brain", false), item("relay-2ch-5v", 1, "passive", false), item("dht22-temp-humidity-sensor", 1, "sensing", false)], desc: "Wi-Fi smart home automation using safe 5V/12V demo loads." },
    { slug: "innovativeyou-smart-door-lock-rfid", name: "InnovativeyoU Smart RFID Door Lock (Standard)", family: "smart-door-lock", pt: "iot", conn: ["Wi-Fi"], items: [item("esp32-devkit-v1", 1, "brain", false), item("rfid-rc522-module", 1, "sensing", false), item("sg90-micro-servo", 1, "motion", false), item("lcd-1602-i2c", 1, "extras", false)], desc: "RFID card + servo deadbolt smart lock with LCD status." },
    { slug: "innovativeyou-smart-door-lock-keypad", name: "InnovativeyoU Keypad PIN Door Lock (Basic)", family: "smart-door-lock", pt: "iot", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("keypad-4x4-membrane", 1, "sensing", false), item("sg90-micro-servo", 1, "motion", false), item("lcd-1602-i2c", 1, "extras", false)], desc: "4x4 keypad PIN-protected door lock prototype." },
    { slug: "innovativeyou-smart-door-lock-fingerprint", name: "InnovativeyoU Biometric Fingerprint Door Lock (Pro)", family: "smart-door-lock", pt: "iot", conn: ["Wi-Fi"], items: [item("esp32-devkit-v1", 1, "brain", false), item("fingerprint-r307", 1, "sensing", false), item("sg90-micro-servo", 1, "motion", false), item("oled-096-i2c", 1, "extras", false)], desc: "Optical fingerprint + Wi-Fi logging smart lock." },
    { slug: "innovativeyou-rfid-attendance-esp32", name: "InnovativeyoU RFID Attendance System (Google Sheets)", family: "rfid-attendance", pt: "iot", conn: ["Wi-Fi"], items: [item("esp32-devkit-v1", 1, "brain", false), item("rfid-rc522-module", 1, "sensing", false), item("oled-096-i2c", 1, "extras", false)], desc: "ESP32 Wi-Fi RFID attendance logger with Google Sheets webhook support." },
    { slug: "innovativeyou-iot-weather-station-esp32", name: "InnovativeyoU IoT Weather Station (Standard)", family: "weather-station", pt: "iot", conn: ["Wi-Fi"], items: [item("esp32-devkit-v1", 1, "brain", false), item("bme280-environmental-sensor", 1, "sensing", false), item("rain-water-sensor", 1, "sensing", false), item("oled-096-i2c", 1, "extras", false)], desc: "Real-time Wi-Fi weather station measuring temp, humidity, pressure & rain." },
    { slug: "innovativeyou-air-quality-monitor-mq2", name: "InnovativeyoU Air Quality & Gas Monitor (Basic)", family: "air-quality", pt: "iot", conn: ["Wi-Fi"], items: [item("esp8266-nodemcu-v3", 1, "brain", false), item("mq2-gas-smoke-sensor", 1, "sensing", false), item("bme280-environmental-sensor", 1, "sensing", false)], desc: "IoT indoor air quality & smoke monitor." },
    { slug: "innovativeyou-smart-irrigation-esp32", name: "InnovativeyoU Smart Plant Irrigation (Standard)", family: "smart-irrigation", pt: "environment", conn: ["Wi-Fi"], items: [item("esp32-devkit-v1", 1, "brain", false), item("soil-moisture-cap", 1, "sensing", false), item("water-pump-5v", 1, "motion", false), item("relay-2ch-5v", 1, "passive", false)], desc: "Automated soil-moisture plant watering with Wi-Fi alerts." },
    { slug: "innovativeyou-smart-street-light-ldr", name: "InnovativeyoU Smart Auto Street Light (Basic)", family: "street-light", pt: "student-project", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("ldr-buzzer-pack", 1, "sensing", false), item("ir-obstacle-sensor", 2, "sensing", false)], desc: "LDR + IR vehicle-sensing street light model." },
    { slug: "innovativeyou-smart-parking-system", name: "InnovativeyoU Smart Parking Slot Counter (Basic)", family: "smart-parking", pt: "student-project", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("ir-obstacle-sensor", 3, "sensing", false), item("sg90-micro-servo", 1, "motion", false), item("lcd-1602-i2c", 1, "extras", false)], desc: "Automated gate + LCD slot availability counter." },
    { slug: "innovativeyou-smart-dustbin-ultrasonic", name: "InnovativeyoU Touchless Smart Dustbin (Basic)", family: "smart-dustbin", pt: "student-project", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("hc-sr04-ultrasonic-sensor", 1, "sensing", false), item("sg90-micro-servo", 1, "motion", false)], desc: "Ultrasonic lid-opening touchless dustbin." },
    { slug: "innovativeyou-water-level-tank-ctrl", name: "InnovativeyoU Automatic Water Tank Controller (Basic)", family: "water-level", pt: "student-project", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("hc-sr04-ultrasonic-sensor", 1, "sensing", false), item("water-pump-5v", 1, "motion", false), item("relay-2ch-5v", 1, "passive", false)], desc: "Non-contact ultrasonic tank level monitor & pump controller." },
    { slug: "innovativeyou-water-flow-meter-iot", name: "InnovativeyoU Smart Water Flow Meter (Standard)", family: "water-flow", pt: "iot", conn: ["Wi-Fi"], items: [item("esp32-devkit-v1", 1, "brain", false), item("water-flow-yfs201", 1, "sensing", false), item("oled-096-i2c", 1, "extras", false)], desc: "Hall-effect flow rate & total volume IoT meter." },
    { slug: "innovativeyou-gas-leak-fire-alarm", name: "InnovativeyoU Gas Leakage & Fire Alarm (Basic)", family: "gas-leak-alarm", pt: "student-project", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("mq2-gas-smoke-sensor", 1, "sensing", false), item("ldr-buzzer-pack", 1, "extras", false), item("lcd-1602-i2c", 1, "extras", false)], desc: "LPG/smoke threshold detector with buzzer & LCD warning." },
    { slug: "innovativeyou-gsm-sms-alert-system", name: "InnovativeyoU GSM/SMS Security Alert System (Standard)", family: "gsm-alert", pt: "iot", conn: ["GSM"], items: [item("arduino-uno-r3", 1, "brain", false), item("gsm-sim800l", 1, "communication", false), item("pir-hc-sr501", 1, "sensing", false)], desc: "PIR motion-triggered SMS alert system." },
    { slug: "innovativeyou-gps-vehicle-tracker", name: "InnovativeyoU GPS + GSM Vehicle Tracker (Pro)", family: "gps-tracker", pt: "iot", conn: ["GSM", "GPS"], items: [item("arduino-uno-r3", 1, "brain", false), item("neo6m-gps-module", 1, "sensing", false), item("gsm-sim800l", 1, "communication", false)], desc: "Live GPS coordinate reporting over GSM." },
    { slug: "innovativeyou-lora-sensor-link", name: "InnovativeyoU LoRa 433MHz Long-Range Sensor Link (Pro)", family: "lora-link", pt: "iot", conn: ["LoRa"], items: [item("esp32-devkit-v1", 2, "brain", false), item("lora-sx1278-433", 2, "communication", false), item("dht22-temp-humidity-sensor", 1, "sensing", false)], desc: "Point-to-point LoRa telemetry link for remote sensors." },
    { slug: "innovativeyou-led-matrix-notice-board", name: "InnovativeyoU Wi-Fi LED Matrix Notice Board (Standard)", family: "notice-board", pt: "iot", conn: ["Wi-Fi"], items: [item("esp8266-nodemcu-v3", 1, "brain", false), item("led-matrix-max7219", 2, "extras", false)], desc: "Scrolling Wi-Fi announcement display board." },
    // Basic Electronics
    { slug: "innovativeyou-basic-electronics-555-lab", name: "InnovativeyoU 555-Timer & Breadboard Circuits Lab (Basic)", family: "basic-electronics", pt: "electronics", conn: ["none"], items: [item("830-point-breadboard", 1, "frame", false), item("555-timer-pack", 1, "extras", false), item("ldr-buzzer-pack", 1, "sensing", false), item("jumper-wire-combo-120", 1, "extras", false)], desc: "Solderless 555 timer, clap/light switch, rain alarm & LED circuits." },
    { slug: "innovativeyou-traffic-light-controller", name: "InnovativeyoU Smart Traffic Light Controller (Basic)", family: "traffic-light", pt: "electronics", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("830-point-breadboard", 1, "frame", false), item("555-timer-pack", 1, "extras", false), item("hc-sr04-ultrasonic-sensor", 1, "sensing", false)], desc: "Density-aware 4-way traffic signal controller." },
    { slug: "innovativeyou-temp-controlled-fan", name: "InnovativeyoU Temperature-Controlled Fan Demo (Basic)", family: "temp-fan", pt: "electronics", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("dht22-temp-humidity-sensor", 1, "sensing", false), item("l298n-motor-driver", 1, "motion", false), item("bo-geared-motor-150rpm", 1, "motion", false)], desc: "PWM fan speed control based on ambient temperature." },
    { slug: "innovativeyou-10-sensor-learning-kit", name: "InnovativeyoU Multi-Sensor Learning Kit (Standard)", family: "sensor-learning", pt: "starter", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("830-point-breadboard", 1, "frame", false), item("hc-sr04-ultrasonic-sensor", 1, "sensing", false), item("dht22-temp-humidity-sensor", 1, "sensing", false), item("ir-obstacle-sensor", 1, "sensing", false), item("mq2-gas-smoke-sensor", 1, "sensing", false), item("mpu6050-6axis-imu", 1, "sensing", false), item("pir-hc-sr501", 1, "sensing", false)], desc: "Comprehensive sensor lab with ultrasonic, IMU, gas, PIR, IR, and climate sensors." },
    // Health & Accessibility (educational, not medical)
    { slug: "innovativeyou-smart-blind-stick-edu", name: "InnovativeyoU Ultrasonic Smart Blind-Stick Prototype (Basic)", family: "blind-stick", pt: "health", conn: ["none"], items: [item("arduino-nano-v3-type-c", 1, "brain", false), item("hc-sr04-ultrasonic-sensor", 1, "sensing", false), item("ldr-buzzer-pack", 1, "extras", false)], desc: "Educational obstacle-alert walking stick prototype. Educational, not a medical device." },
    { slug: "innovativeyou-heart-rate-spo2-learning", name: "InnovativeyoU Pulse & SpO2 Learning Monitor (Standard)", family: "pulse-learning", pt: "health", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("max30102-pulse", 1, "sensing", false), item("oled-096-i2c", 1, "extras", false)], desc: "Optical PPG signal learning kit. Educational, not a medical device." },
    { slug: "innovativeyou-contactless-dispenser-demo", name: "InnovativeyoU Contactless Pump Dispenser Demo (Basic)", family: "dispenser-demo", pt: "health", conn: ["none"], items: [item("arduino-nano-v3-type-c", 1, "brain", false), item("ir-obstacle-sensor", 1, "sensing", false), item("water-pump-5v", 1, "motion", false)], desc: "IR-triggered automatic pump dispenser model. Educational, not a medical device." },
    // AI & Vision
    { slug: "innovativeyou-face-recognition-lock-rpi", name: "InnovativeyoU Raspberry Pi Face-Recognition Lock (Pro)", family: "face-lock", pt: "ai-vision", conn: ["Wi-Fi"], items: [item("rpi-4b-4gb", 1, "brain", false), item("sg90-micro-servo", 1, "motion", false), item("oled-096-i2c", 1, "extras", false)], desc: "OpenCV face-recognition access prototype on Raspberry Pi 4B." },
    { slug: "innovativeyou-esp32-cam-object-stream", name: "InnovativeyoU ESP32-CAM Vision Streamer (Standard)", family: "esp32-cam-vision", pt: "ai-vision", conn: ["Wi-Fi"], items: [item("esp32-cam-ov2640", 1, "brain", false), item("jumper-wire-combo-120", 1, "extras", false)], desc: "Wi-Fi live video streaming & motion capture starter." },
    // Learning Platforms (Basic/Standard/Pro)
    { slug: "innovativeyou-arduino-starter-basic", name: "InnovativeyoU Arduino Starter Kit (Basic)", family: "arduino-starter", pt: "starter", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("830-point-breadboard", 1, "frame", false), item("jumper-wire-combo-120", 1, "extras", false), item("hc-sr04-ultrasonic-sensor", 1, "sensing", false), item("sg90-micro-servo", 1, "motion", false)], desc: "Core Arduino Uno R3 solderless starter kit." },
    { slug: "innovativeyou-arduino-starter-pro", name: "InnovativeyoU Arduino Maker Lab (Pro)", family: "arduino-starter", pt: "starter", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("830-point-breadboard", 1, "frame", false), item("jumper-wire-combo-120", 1, "extras", false), item("digital-multimeter-basic", 1, "extras", false), item("oled-096-i2c", 1, "extras", false), item("bme280-environmental-sensor", 1, "sensing", false)], desc: "Complete Arduino lab with multimeter, OLED, and environmental sensors." },
    { slug: "innovativeyou-esp32-iot-starter-standard", name: "InnovativeyoU ESP32 IoT Starter Kit (Standard)", family: "esp32-starter", pt: "starter", conn: ["Wi-Fi", "Bluetooth"], items: [item("esp32-devkit-v1", 1, "brain", false), item("830-point-breadboard", 1, "frame", false), item("jumper-wire-combo-120", 1, "extras", false), item("dht22-temp-humidity-sensor", 1, "sensing", false), item("oled-096-i2c", 1, "extras", false)], desc: "ESP32 Wi-Fi & Bluetooth IoT starter bundle." },
    { slug: "innovativeyou-rpi-starter-pro", name: "InnovativeyoU Raspberry Pi 4B Starter Kit (Pro)", family: "rpi-starter", pt: "starter", conn: ["Wi-Fi", "Bluetooth"], items: [item("rpi-4b-4gb", 1, "brain", false), item("830-point-breadboard", 1, "frame", false), item("4ch-logic-level-shifter", 1, "passive", false), item("bme280-environmental-sensor", 1, "sensing", false)], desc: "Raspberry Pi 4B desktop & GPIO learning kit." },
    // Mechanical / Automotive (educational)
    { slug: "innovativeyou-ev-model-car-battery-meter", name: "InnovativeyoU EV Model Car with Battery Meter (Basic)", family: "ev-model", pt: "automotive", conn: ["none"], items: [item("2wd-robot-chassis-kit", 1, "frame", false), item("arduino-uno-r3", 1, "brain", false), item("l298n-motor-driver", 1, "motion", false), item("oled-096-i2c", 1, "extras", false)], desc: "Educational EV drivetrain model with live battery voltage display." },
    { slug: "innovativeyou-regenerative-braking-demo", name: "InnovativeyoU Regenerative Braking Demo (Standard)", family: "regen-braking", pt: "automotive", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("bo-geared-motor-150rpm", 2, "motion", false), item("oled-096-i2c", 1, "extras", false)], desc: "Demonstrates kinetic energy recovery into a storage cell during braking." },
    { slug: "innovativeyou-speedometer-rpm-meter", name: "InnovativeyoU Digital Speedometer & RPM Meter (Basic)", family: "rpm-meter", pt: "automotive", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("ir-obstacle-sensor", 1, "sensing", false), item("lcd-1602-i2c", 1, "extras", false)], desc: "Optical IR tachometer measuring wheel RPM and linear speed." },
    { slug: "innovativeyou-anti-collision-vehicle-demo", name: "InnovativeyoU Anti-Collision Braking Vehicle Demo (Standard)", family: "anti-collision", pt: "automotive", conn: ["none"], items: [item("2wd-robot-chassis-kit", 1, "frame", false), item("arduino-uno-r3", 1, "brain", false), item("hc-sr04-ultrasonic-sensor", 1, "sensing", false), item("l298n-motor-driver", 1, "motion", false)], desc: "Automatic emergency braking vehicle prototype using ultrasonic distance." },
    { slug: "innovativeyou-automatic-rain-wiper-demo", name: "InnovativeyoU Automatic Rain-Sensing Wiper Demo (Basic)", family: "auto-wiper", pt: "automotive", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("rain-water-sensor", 1, "sensing", false), item("sg90-micro-servo", 1, "motion", false)], desc: "Rain-intensity-controlled servo wiper demonstration." },
    { slug: "innovativeyou-hybrid-solar-ev-model", name: "InnovativeyoU Hybrid Solar-EV Model Car (Standard)", family: "hybrid-ev", pt: "automotive", conn: ["none"], items: [item("2wd-robot-chassis-kit", 1, "frame", false), item("solar-panel-6v-2w", 1, "solar", false), item("tp4056-type-c-charger", 1, "power", false), item("l298n-motor-driver", 1, "motion", false)], desc: "Solar-assisted electric vehicle educational model." },
    // Environment & Agriculture
    { slug: "innovativeyou-hydroponic-monitor-iot", name: "InnovativeyoU Hydroponic Environment Monitor (Standard)", family: "hydroponic", pt: "environment", conn: ["Wi-Fi"], items: [item("esp32-devkit-v1", 1, "brain", false), item("dht22-temp-humidity-sensor", 1, "sensing", false), item("water-pump-5v", 1, "motion", false), item("oled-096-i2c", 1, "extras", false)], desc: "Nutrient circulation & microclimate monitor for hydroponic setups." },
    { slug: "innovativeyou-rainwater-harvesting-monitor", name: "InnovativeyoU Rainwater Harvesting Level Monitor (Basic)", family: "rainwater-monitor", pt: "environment", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("hc-sr04-ultrasonic-sensor", 1, "sensing", false), item("rain-water-sensor", 1, "sensing", false), item("lcd-1602-i2c", 1, "extras", false)], desc: "Sump level and rainfall detection educational monitor." },
    { slug: "innovativeyou-farm-intrusion-alert", name: "InnovativeyoU Farm Perimeter Intrusion Alert (Basic)", family: "farm-alert", pt: "environment", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("pir-hc-sr501", 1, "sensing", false), item("ldr-buzzer-pack", 1, "extras", false)], desc: "PIR motion-activated perimeter buzzer & light alert." },
    { slug: "innovativeyou-grain-temp-monitor", name: "InnovativeyoU Grain Storage Temp & Humidity Monitor (Basic)", family: "grain-monitor", pt: "environment", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("dht22-temp-humidity-sensor", 1, "sensing", false), item("lcd-1602-i2c", 1, "extras", false)], desc: "Storage silo temperature & humidity threshold monitor." },
    // More Basic Electronics
    { slug: "innovativeyou-clap-switch-circuit", name: "InnovativeyoU Clap Switch & Sound Trigger Lab (Basic)", family: "clap-switch", pt: "electronics", conn: ["none"], items: [item("830-point-breadboard", 1, "frame", false), item("555-timer-pack", 1, "extras", false), item("jumper-wire-combo-120", 1, "extras", false)], desc: "Latching 555-timer sound/clap switch circuit kit." },
    { slug: "innovativeyou-auto-night-lamp-ldr", name: "InnovativeyoU Automatic Night Lamp (LDR) Kit (Basic)", family: "night-lamp", pt: "electronics", conn: ["none"], items: [item("830-point-breadboard", 1, "frame", false), item("ldr-buzzer-pack", 1, "sensing", false), item("555-timer-pack", 1, "extras", false)], desc: "Solderless LDR dusk-to-dawn automatic night lamp." },
    { slug: "innovativeyou-digital-thermometer-oled", name: "InnovativeyoU Digital Thermometer with OLED (Basic)", family: "digital-thermometer", pt: "electronics", conn: ["none"], items: [item("arduino-nano-v3-type-c", 1, "brain", false), item("dht22-temp-humidity-sensor", 1, "sensing", false), item("oled-096-i2c", 1, "extras", false)], desc: "Compact digital temperature & humidity readout." },
    { slug: "innovativeyou-arduino-piano-music-box", name: "InnovativeyoU Arduino Tone Piano & Music Box (Basic)", family: "arduino-piano", pt: "electronics", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("830-point-breadboard", 1, "frame", false), item("ldr-buzzer-pack", 1, "extras", false), item("jumper-wire-combo-120", 1, "extras", false)], desc: "Programmable piezo-buzzer musical keyboard." },
    { slug: "innovativeyou-electronic-dice-555", name: "InnovativeyoU Electronic LED Dice (555 Timer) Kit (Basic)", family: "electronic-dice", pt: "electronics", conn: ["none"], items: [item("830-point-breadboard", 1, "frame", false), item("555-timer-pack", 1, "extras", false), item("jumper-wire-combo-120", 1, "extras", false)], desc: "Random-roll 7-LED electronic dice using NE555 astable clock." },
    { slug: "innovativeyou-display-basics-lcd-oled", name: "InnovativeyoU Display Basics Kit (LCD + OLED + Matrix)", family: "display-basics", pt: "electronics", conn: ["none"], items: [item("arduino-uno-r3", 1, "brain", false), item("lcd-1602-i2c", 1, "extras", false), item("oled-096-i2c", 1, "extras", false), item("led-matrix-max7219", 1, "extras", false)], desc: "Learn I2C & SPI display interfacing across 3 display types." },
  ];

  for (const sp of studentProjects) {
    kits.push({
      slug: sp.slug,
      name: sp.name,
      family: sp.family,
      projectType: sp.pt,
      sizeClass: "small",
      tier: sp.slug.includes("-pro") ? "pro" : sp.slug.includes("-standard") ? "standard" : "basic",
      level: sp.slug.includes("-pro") ? "advanced" : sp.slug.includes("-standard") ? "intermediate" : "beginner",
      difficulty: sp.slug.includes("-pro") ? "4/5" : sp.slug.includes("-standard") ? "3/5" : "1/5",
      solderingRequired: false,
      buildType: "no-soldering",
      platform: sp.name.includes("ESP32") ? "ESP32" : sp.name.includes("Raspberry") ? "Raspberry Pi" : "Arduino",
      powerSource: "USB",
      connectivity: sp.conn,
      estimatedBuildTime: "2-4 hours",
      suitabilityTags: ["Mini project", "Major / final-year project", "Diploma", "Science exhibition (supervised)"],
      branchTags: ["ECE", "CS/IoT", "EEE"],
      tags: [sp.pt, sp.family, sp.name.toLowerCase()],
      description: sp.desc,
      learningOutcomes: ["Embedded C/MicroPython programming", "Sensor interfacing & calibration"],
      safetyNotes: sp.pt === "health" ? "Educational, not a medical device. Low-voltage USB power only." : "Double-check 3.3V vs 5V logic levels before powering.",
      includedChecklist: ["Controller board", "Required sensors & actuators", "Jumper wires"],
      notIncludedChecklist: ["USB data cable / 5V adapter (if not listed)"],
      items: sp.items,
    });
  }

  // =========================================================================
  // 6F. PACKS & BUNDLES + BULK CLASS KITS (15 kits)
  // =========================================================================
  const packSpecs = [
    { slug: "innovativeyou-class-pack-10-arduino", name: "InnovativeyoU Classroom Pack: 10x Arduino Starter Kits", family: "class-pack", qty: 10, items: [item("arduino-uno-r3", 10, "brain", false), item("830-point-breadboard", 10, "frame", false), item("jumper-wire-combo-120", 10, "extras", false), item("hc-sr04-ultrasonic-sensor", 10, "sensing", false)] },
    { slug: "innovativeyou-class-pack-20-arduino", name: "InnovativeyoU Classroom Pack: 20x Arduino Starter Kits", family: "class-pack", qty: 20, items: [item("arduino-uno-r3", 20, "brain", false), item("830-point-breadboard", 20, "frame", false), item("jumper-wire-combo-120", 20, "extras", false), item("hc-sr04-ultrasonic-sensor", 20, "sensing", false)] },
    { slug: "innovativeyou-ece-mini-project-pack", name: "InnovativeyoU ECE Mini-Project Bundle (5-in-1)", family: "branch-pack", qty: 1, items: [item("arduino-uno-r3", 1, "brain", false), item("esp32-devkit-v1", 1, "brain", false), item("hc-sr04-ultrasonic-sensor", 2, "sensing", false), item("mq2-gas-smoke-sensor", 1, "sensing", false), item("oled-096-i2c", 1, "extras", false), item("l298n-motor-driver", 1, "motion", false)] },
    { slug: "innovativeyou-cs-iot-project-pack", name: "InnovativeyoU CS/IoT Project Bundle (ESP32 + Sensors)", family: "branch-pack", qty: 1, items: [item("esp32-devkit-v1", 2, "brain", false), item("bme280-environmental-sensor", 1, "sensing", false), item("rfid-rc522-module", 1, "sensing", false), item("oled-096-i2c", 1, "extras", false)] },
    { slug: "innovativeyou-diploma-exhibition-pack", name: "InnovativeyoU Diploma & Exhibition Ready Bundle", family: "branch-pack", qty: 1, items: [item("arduino-uno-r3", 1, "brain", false), item("2wd-robot-chassis-kit", 1, "frame", false), item("l298n-motor-driver", 1, "motion", false), item("hc-sr04-ultrasonic-sensor", 1, "sensing", false), item("ir-obstacle-sensor", 2, "sensing", false), item("sg90-micro-servo", 2, "motion", false)] },
  ];

  for (const pk of packSpecs) {
    kits.push({
      slug: pk.slug,
      name: pk.name,
      family: pk.family,
      projectType: "pack",
      sizeClass: "large",
      tier: "pro",
      level: "beginner",
      difficulty: "2/5",
      solderingRequired: false,
      buildType: "no-soldering",
      platform: "Arduino",
      powerSource: "USB",
      connectivity: ["none"],
      estimatedBuildTime: "Multiple builds",
      suitabilityTags: ["Mini project", "Major / final-year project", "Diploma", "Science exhibition (supervised)"],
      branchTags: ["ECE", "EEE", "Mechatronics", "CS/IoT"],
      tags: ["pack", "bundle", pk.family],
      description: `${pk.name} with bulk pricing and project report starter + viva questions included.`,
      learningOutcomes: ["Rapid prototyping across multiple project domains"],
      safetyNotes: "Supervise classroom/lab power distribution.",
      includedChecklist: ["All listed controllers, sensors & wiring"],
      notIncludedChecklist: ["Laptops & USB cables"],
      items: pk.items,
    });
  }

  return kits;
}

async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) {
    console.error("Missing Firebase Admin credentials in .env.local");
    process.exit(1);
  }

  initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  const db = getFirestore();

  // 1. Ensure all placeholder products exist (never overwrite real products)
  const existingProdSnap = await db.collection("products").get();
  const existingProds = new Map<string, Product>();
  for (const d of existingProdSnap.docs) {
    existingProds.set(d.id, { ...(d.data() as Product), id: d.id });
  }

  const allKits = buildCatalogue();

  // Track which kits use each placeholder for docs/kit-parts-to-source.csv
  const placeholderUsage = new Map<string, string[]>();
  for (const k of allKits) {
    for (const ki of k.items) {
      if (PLACEHOLDER_PRODUCTS.some((p) => p.id === ki.product_id)) {
        const arr = placeholderUsage.get(ki.product_id) ?? [];
        arr.push(k.slug);
        placeholderUsage.set(ki.product_id, arr);
      }
    }
  }

  // Write docs/kit-parts-to-source.csv
  fs.mkdirSync(path.resolve(process.cwd(), "docs"), { recursive: true });
  const csvLines = ["part_id,part_type,required_specs,which_kits_use_it,target_budget_band"];
  for (const ph of PLACEHOLDER_PRODUCTS) {
    const usedIn = (placeholderUsage.get(ph.id) ?? []).join(" | ");
    csvLines.push(
      `"${ph.id}","${ph.partType}","${ph.requiredSpecs.replace(/"/g, '""')}","${usedIn}","${ph.budgetBand}"`
    );
  }
  fs.writeFileSync(path.resolve(process.cwd(), "docs/kit-parts-to-source.csv"), csvLines.join("\n"), "utf8");

  const nowIsoPh = new Date().toISOString();
  const phBatch = db.batch();
  let createdPlaceholders = 0;
  for (const ph of PLACEHOLDER_PRODUCTS) {
    if (existingProds.has(ph.id)) continue;
    const docData: Partial<Product> & Record<string, unknown> = {
      id: ph.id,
      sku: ph.sku,
      name: ph.name,
      slug: ph.id,
      brand: "To Be Sourced",
      short_description: `${ph.partType} — ${ph.requiredSpecs} (supplier to be confirmed).`,
      description: `Placeholder product for ${ph.partType}. Required specs: ${ph.requiredSpecs}. Target budget: ${ph.budgetBand}.`,
      category_id: ph.categoryId,
      price_paise: 0,
      mrp_paise: 0,
      gst_rate: 18,
      stock_qty: 0,
      is_active: true,
      is_placeholder: true,
      availability: "coming_soon",
      supplier_note: "supplier to be confirmed",
      wireless_bands: ph.wirelessBands ?? [],
      tags: ph.tags,
      applications: [],
      attributes: { verification_status: "unverified" },
      created_at: nowIsoPh,
      updated_at: nowIsoPh,
    };
    existingProds.set(ph.id, docData as Product);
    if (!dryRun) {
      phBatch.set(db.collection("products").doc(ph.id), docData);
      createdPlaceholders++;
    }
  }
  if (!dryRun && createdPlaceholders > 0) {
    await phBatch.commit();
    console.log(`Created ${createdPlaceholders} placeholder products.`);
  }

  // Deduplicate by slug and slice by batch if requested
  const seenSlugs = new Set<string>();
  const uniqueKits = allKits.filter((k) => {
    if (seenSlugs.has(k.slug)) return false;
    seenSlugs.add(k.slug);
    return true;
  });

  const BATCH_SIZE = 25;
  const selectedKits = targetBatch
    ? uniqueKits.slice((targetBatch - 1) * BATCH_SIZE, targetBatch * BATCH_SIZE)
    : uniqueKits;

  const stats = {
    total: selectedKits.length,
    published: 0,
    draftCompliance: 0,
    rejectedIp: 0,
    inStock: 0,
    comingSoon: 0,
    byFamily: {} as Record<string, number>,
  };

  const nowIso = new Date().toISOString();
  let writeBatch = db.batch();
  let ops = 0;

  for (const bp of selectedKits) {
    const ipCheck = checkIpAndNaming({
      name: bp.name,
      slug: bp.slug,
      family: bp.family,
      description: bp.description,
      tags: bp.tags,
    });
    if (!ipCheck.passed) {
      stats.rejectedIp++;
      console.warn(`IP REJECTED ${bp.slug}:`, ipCheck.violations);
      continue;
    }

    const resolvedProducts = bp.items
      .map((ki) => existingProds.get(ki.product_id))
      .filter((p): p is Product => Boolean(p));

    const compat = evaluateCompatibility(
      resolvedProducts.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        quantity: bp.items.find((i) => i.product_id === p.id)?.quantity ?? 1,
        electrical: p.product_electrical ?? null,
      }))
    );

    const hasPlaceholder = resolvedProducts.some(
      (p) => p.is_placeholder || p.availability === "coming_soon" || (p.price_paise ?? 0) <= 0
    );

    const compliance = evaluateKitCompliance(
      {
        name: bp.name,
        description: bp.description,
        projectType: bp.projectType,
        intendedAgeMin: 14,
        connectivity: bp.connectivity,
        safetyNotes: bp.safetyNotes,
        legalNotes: bp.legalNotes,
        importForm: bp.projectType === "drone" ? "components" : undefined,
      },
      resolvedProducts
    );

    const canPublish = compliance.canPublish && compat.overallVerdict !== "incompatible";
    const status = canPublish ? "published" : "draft";
    const availability = hasPlaceholder
      ? "coming_soon"
      : resolvedProducts.every((p) => (p.stock_qty ?? 0) > 0)
        ? "in_stock"
        : "partial";

    if (status === "published") stats.published++;
    else stats.draftCompliance++;
    if (availability === "in_stock") stats.inStock++;
    else stats.comingSoon++;
    stats.byFamily[bp.projectType] = (stats.byFamily[bp.projectType] ?? 0) + 1;

    const separatePaise = hasPlaceholder
      ? 0
      : bp.items.reduce((sum, ki) => {
          const p = existingProds.get(ki.product_id);
          return sum + (p?.price_paise ?? 0) * ki.quantity;
        }, 0);
    const discount = bp.tier === "pro" ? 15 : bp.tier === "standard" ? 12 : 10;
    const pricePaise = hasPlaceholder ? 0 : Math.round(separatePaise * (1 - discount / 100));

    const kitDoc: Partial<Kit> & Record<string, unknown> = {
      id: bp.slug,
      name: bp.name,
      slug: bp.slug,
      family: bp.family,
      familySlug: bp.family,
      description: bp.description,
      projectType: bp.projectType,
      sizeClass: bp.sizeClass,
      performanceTier: bp.tier,
      tier: bp.tier,
      buildType: bp.buildType,
      level: bp.level,
      difficulty: bp.difficulty,
      ageRange: "14+",
      intendedAgeMin: 14,
      solderingRequired: bp.solderingRequired,
      platform: bp.platform,
      powerSource: bp.powerSource,
      connectivity: bp.connectivity,
      estimatedBuildTime: bp.estimatedBuildTime,
      suitabilityTags: bp.suitabilityTags,
      branchTags: bp.branchTags,
      tags: bp.tags,
      learningOutcomes: bp.learningOutcomes,
      safetyNotes: bp.safetyNotes,
      legalNotes: bp.legalNotes ?? [],
      includedChecklist: bp.includedChecklist,
      notIncludedChecklist: bp.notIncludedChecklist,
      designGoals: bp.designGoals ?? [],
      buildableModels: bp.buildableModels ?? [],
      scaleClass: bp.scaleClass ?? null,
      driveType: bp.driveType ?? null,
      terrain: bp.terrain ?? null,
      completionLevel: bp.completionLevel ?? null,
      importForm: bp.projectType === "drone" ? "components" : undefined,
      discount_percent: discount,
      bundleDiscountPercent: discount,
      computed_separate_paise: separatePaise,
      computed_price_paise: pricePaise,
      availability,
      in_stock: availability === "in_stock",
      compatibilityStatus: compat.overallVerdict,
      ipCheck,
      complianceStatus: compliance.complianceStatus,
      complianceFlags: compliance.flags,
      status,
      is_active: status === "published",
      createdBy: "admin",
      items: bp.items,
      projectReportStarter: `Title: ${bp.name}\nObjective: Design and implement ${bp.family.replace(/-/g, " ")} using ${bp.platform}.\nBlock Diagram: Power -> ${bp.platform} -> Sensors/Actuators.`,
      vivaQuestions: [
        { q: `What is the role of ${bp.platform} in this kit?`, a: `It serves as the main controller coordinating sensors, logic, and actuators.` },
        { q: "Why must motor drivers or BECs be used instead of direct GPIO power?", a: "Microcontroller pins cannot safely supply high inductive motor currents." },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (!dryRun) {
      writeBatch.set(db.collection("kits").doc(bp.slug), kitDoc, { merge: true });
      ops++;
      if (ops >= 400) {
        await writeBatch.commit();
        writeBatch = db.batch();
        ops = 0;
      }
    }
  }

  if (!dryRun && ops > 0) {
    await writeBatch.commit();
  }

  console.log("=== KIT GENERATION REPORT ===");
  console.log(JSON.stringify(stats, null, 2));
  console.log("Sourcing CSV written to docs/kit-parts-to-source.csv");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
