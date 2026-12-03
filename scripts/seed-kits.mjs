/**
 * Seed comprehensive Kits catalogue (Kids/Beginner, Drones, IoT/Home, Advanced, School/College)
 * using ONLY real catalogue products in Firestore.
 * Kits missing required parts from the catalogue are saved as status: "draft" with missing_parts listed.
 *
 * Usage: node scripts/seed-kits.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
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

const projectId = process.env.FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

if (!projectId || !clientEmail || !privateKey) {
  console.error("Missing Firebase Admin credentials in .env.local");
  process.exit(1);
}

initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
const db = getFirestore();

const item = (product_id, quantity = 1, role = "extras", is_optional = false, is_swappable = false, swap_group = null) => ({
  id: `${product_id}-${role}`,
  product_id,
  quantity,
  role,
  is_optional,
  is_swappable,
  swap_group,
});

const KITS_CATALOGUE = [
  // === KIDS & BEGINNER ===
  {
    id: "arduino-beginner-kit-basic",
    name: "Arduino Beginner Starter Kit (Basic)",
    slug: "arduino-beginner-kit",
    familySlug: "arduino-beginner",
    description: "Everything needed to learn digital I/O, PWM, ultrasonic sensing, and servos with Arduino Uno R3. No soldering required.",
    projectType: "starter",
    ageRange: "10+",
    difficulty: "1/5",
    level: "beginner",
    sizeClass: "small",
    performanceTier: "basic",
    solderingRequired: false,
    estimatedBuildTime: "1-2 hours",
    learningOutcomes: ["Digital I/O & PWM", "Ultrasonic distance measurement", "Servo motor control"],
    safetyNotes: "Adult supervision recommended for ages under 12. Power via USB 5V.",
    discount_percent: 12,
    tags: ["arduino", "starter", "beginner", "kids", "no-soldering"],
    items: [
      item("arduino-uno-r3", 1, "brain", false, true, "mcu"),
      item("830-point-breadboard", 1, "frame", false),
      item("jumper-wire-combo-120", 1, "extras", false),
      item("hc-sr04-ultrasonic-sensor", 1, "sensing", false),
      item("sg90-micro-servo", 1, "motion", false),
    ],
  },
  {
    id: "arduino-beginner-kit-pro",
    name: "Arduino Maker Pro Kit (Sensors + Multimeter)",
    slug: "arduino-beginner-kit-pro",
    familySlug: "arduino-beginner",
    description: "Expanded Arduino starter bundle with multiple sensors, motor driver, and digital multimeter for debugging.",
    projectType: "starter",
    ageRange: "12+",
    difficulty: "2/5",
    level: "beginner",
    sizeClass: "small",
    performanceTier: "pro",
    solderingRequired: false,
    estimatedBuildTime: "3-4 hours",
    learningOutcomes: ["Multi-sensor integration", "I2C & GPIO interfacing", "Circuit debugging with multimeter"],
    safetyNotes: "Check polarity before powering circuits.",
    discount_percent: 15,
    tags: ["arduino", "pro", "starter", "multimeter", "sensors"],
    items: [
      item("arduino-uno-r3", 1, "brain", false, true, "mcu"),
      item("830-point-breadboard", 1, "frame", false),
      item("jumper-wire-combo-120", 1, "extras", false),
      item("hc-sr04-ultrasonic-sensor", 1, "sensing", false),
      item("dht22-temp-humidity-sensor", 1, "sensing", false),
      item("sg90-micro-servo", 2, "motion", false),
      item("digital-multimeter-basic", 1, "extras", true),
    ],
  },
  {
    id: "esp32-iot-kit",
    name: "ESP32 IoT Starter Kit (Standard)",
    slug: "esp32-iot-kit",
    familySlug: "esp32-starter",
    description: "Build Wi-Fi & BLE smart sensors with ESP32, DHT22, breadboard, and 3.3V-5V level shifting.",
    projectType: "iot",
    ageRange: "12+",
    difficulty: "2/5",
    level: "beginner",
    sizeClass: "small",
    performanceTier: "standard",
    solderingRequired: false,
    estimatedBuildTime: "2 hours",
    learningOutcomes: ["Wi-Fi & BLE web dashboards", "3.3V vs 5V logic safety", "Temperature & humidity logging"],
    safetyNotes: "ESP32 GPIOs are 3.3V only. Use the included logic level shifter for 5V peripherals.",
    discount_percent: 12,
    tags: ["esp32", "iot", "wifi", "ble", "starter"],
    items: [
      item("esp32-devkit-v1", 1, "brain", false, true, "mcu"),
      item("830-point-breadboard", 1, "frame", false),
      item("jumper-wire-combo-120", 1, "extras", false),
      item("dht22-temp-humidity-sensor", 1, "sensing", false),
      item("4ch-logic-level-shifter", 1, "extras", false),
    ],
  },
  {
    id: "obstacle-avoiding-robot-kit",
    name: "Obstacle-Avoiding Robot Car Kit (Standard)",
    slug: "obstacle-avoiding-robot-kit",
    familySlug: "obstacle-car",
    description: "Complete 2WD autonomous robot car with Arduino Uno, HC-SR04 radar pan servo, L298N, and 18650 power.",
    projectType: "robot",
    ageRange: "10+",
    difficulty: "2/5",
    level: "beginner",
    sizeClass: "small",
    performanceTier: "standard",
    solderingRequired: false,
    estimatedBuildTime: "2-3 hours",
    learningOutcomes: ["Autonomous navigation", "H-bridge motor control", "Ultrasonic radar scanning"],
    safetyNotes: "Adult supervision recommended when charging 18650 Li-Ion cells with TP4056.",
    discount_percent: 15,
    tags: ["robot", "obstacle", "car", "2wd", "arduino"],
    items: [
      item("arduino-uno-r3", 1, "brain", false, true, "mcu"),
      item("2wd-robot-chassis-kit", 1, "frame", false),
      item("l298n-motor-driver", 1, "driver", false, true, "driver"),
      item("hc-sr04-ultrasonic-sensor", 1, "sensing", false),
      item("hcsr04-mounting-bracket", 1, "frame", true),
      item("sg90-micro-servo", 1, "motion", false),
      item("jumper-wire-combo-120", 1, "extras", false),
      item("18650-liion-2600mah", 2, "power", false),
      item("2s-18650-battery-holder", 1, "power", false),
      item("tp4056-type-c-charger", 1, "power", true),
    ],
  },
  {
    id: "line-following-robot-kit",
    name: "Line-Following Robot Kit (Standard)",
    slug: "line-following-robot-kit",
    familySlug: "line-follower",
    description: "2WD line-following robot with 3x IR sensors, BO motors, and swappable motor driver.",
    projectType: "robot",
    ageRange: "10+",
    difficulty: "2/5",
    level: "beginner",
    sizeClass: "small",
    performanceTier: "standard",
    solderingRequired: false,
    estimatedBuildTime: "2 hours",
    learningOutcomes: ["IR reflectance sensing", "Differential steering", "Closed-loop line tracking"],
    safetyNotes: "Never short-circuit Li-Ion battery leads.",
    discount_percent: 15,
    tags: ["line-follower", "ir", "robot", "2wd"],
    items: [
      item("arduino-uno-r3", 1, "brain", false, true, "mcu"),
      item("2wd-robot-chassis-kit", 1, "frame", false),
      item("l298n-motor-driver", 1, "driver", false, true, "driver"),
      item("ir-obstacle-sensor", 3, "sensing", false),
      item("jumper-wire-combo-120", 1, "extras", false),
      item("18650-liion-2600mah", 2, "power", false),
      item("2s-18650-battery-holder", 1, "power", false),
    ],
  },
  {
    id: "line-following-pid-pro",
    name: "Line-Following Robot with PID (Pro Competition)",
    slug: "line-following-pid-pro",
    familySlug: "line-follower",
    description: "High-speed N20 metal-gear line follower with TB6612FNG MOSFET driver and 5x IR array for PID tuning.",
    projectType: "robot",
    ageRange: "14+",
    difficulty: "4/5",
    level: "advanced",
    sizeClass: "small",
    performanceTier: "pro",
    solderingRequired: true,
    estimatedBuildTime: "4-6 hours",
    learningOutcomes: ["PID control loops", "High-RPM N20 motor tuning", "MOSFET driver efficiency"],
    safetyNotes: "Soldering iron required for N20 motor leads. Adult supervision for younger makers.",
    discount_percent: 15,
    tags: ["pid", "line-follower", "n20", "tb6612fng", "competition"],
    items: [
      item("arduino-nano-v3-type-c", 1, "brain", false, true, "mcu"),
      item("n20-micro-metal-motor-300rpm", 2, "motion", false),
      item("tb6612fng-motor-driver", 1, "driver", false, true, "driver"),
      item("ir-obstacle-sensor", 5, "sensing", false),
      item("65mm-robot-wheel-pair", 1, "frame", false),
      item("18650-liion-2600mah", 2, "power", false),
      item("2s-18650-battery-holder", 1, "power", false),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },
  {
    id: "bluetooth-controlled-car-kit",
    name: "Bluetooth-Controlled Car Kit",
    slug: "bluetooth-controlled-car-kit",
    familySlug: "phone-robot",
    description: "Control a 2WD robot car from any Android phone via HC-05 Bluetooth SPP and Arduino Uno.",
    projectType: "robot",
    ageRange: "10+",
    difficulty: "2/5",
    level: "beginner",
    sizeClass: "small",
    performanceTier: "standard",
    solderingRequired: false,
    estimatedBuildTime: "2 hours",
    learningOutcomes: ["UART serial communication", "Bluetooth smartphone control", "Motor speed PWM"],
    safetyNotes: "Disconnect HC-05 RX/TX while uploading Arduino sketches.",
    discount_percent: 12,
    tags: ["bluetooth", "hc-05", "car", "smartphone", "robot"],
    items: [
      item("arduino-uno-r3", 1, "brain", false, true, "mcu"),
      item("hc05-bluetooth-module", 1, "communication", false),
      item("2wd-robot-chassis-kit", 1, "frame", false),
      item("l298n-motor-driver", 1, "driver", false, true, "driver"),
      item("jumper-wire-combo-120", 1, "extras", false),
      item("18650-liion-2600mah", 2, "power", false),
      item("2s-18650-battery-holder", 1, "power", false),
    ],
  },
  {
    id: "smartphone-wifi-robot-kit",
    name: "Smartphone Wi-Fi Controlled Robot Kit (ESP32)",
    slug: "smartphone-wifi-robot-kit",
    familySlug: "phone-robot",
    description: "Drive your robot from any phone or laptop browser over Wi-Fi using ESP32 and TB6612FNG.",
    projectType: "robot",
    ageRange: "12+",
    difficulty: "3/5",
    level: "intermediate",
    sizeClass: "small",
    performanceTier: "pro",
    solderingRequired: false,
    estimatedBuildTime: "3 hours",
    learningOutcomes: ["ESP32 WebSocket/HTTP control", "3.3V-compatible motor driving", "Battery regulation"],
    safetyNotes: "Use LM2596 buck converter to regulate 7.4V down to 5V for ESP32 VIN.",
    discount_percent: 12,
    tags: ["esp32", "wifi", "smartphone", "robot"],
    items: [
      item("esp32-devkit-v1", 1, "brain", false, true, "mcu"),
      item("tb6612fng-motor-driver", 1, "driver", false),
      item("2wd-robot-chassis-kit", 1, "frame", false),
      item("lm2596-buck-converter", 1, "power", false),
      item("18650-liion-2600mah", 2, "power", false),
      item("2s-18650-battery-holder", 1, "power", false),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },
  {
    id: "sumo-robot-kit",
    name: "Mini Sumo Robot Kit (Competition)",
    slug: "sumo-robot-kit",
    familySlug: "sumo-robot",
    description: "High-torque N20 metal-gear sumo bot with ultrasonic opponent detection and IR edge sensors.",
    projectType: "robot",
    ageRange: "13+",
    difficulty: "3/5",
    level: "intermediate",
    sizeClass: "small",
    performanceTier: "pro",
    solderingRequired: false,
    estimatedBuildTime: "3 hours",
    learningOutcomes: ["Edge detection state machines", "High-torque gearing", "Sensor fusion"],
    safetyNotes: "Keep fingers clear of wheels during high-torque tests.",
    discount_percent: 12,
    tags: ["sumo", "robot", "n20", "competition"],
    items: [
      item("arduino-nano-v3-type-c", 1, "brain", false),
      item("n20-micro-metal-motor-300rpm", 2, "motion", false),
      item("l298n-motor-driver", 1, "driver", false, true, "driver"),
      item("hc-sr04-ultrasonic-sensor", 1, "sensing", false),
      item("ir-obstacle-sensor", 2, "sensing", false),
      item("65mm-robot-wheel-pair", 1, "frame", false),
      item("18650-liion-2600mah", 2, "power", false),
      item("2s-18650-battery-holder", 1, "power", false),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },
  {
    id: "self-balancing-robot-kit",
    name: "Self-Balancing Two-Wheel Robot Kit",
    slug: "self-balancing-robot-kit",
    familySlug: "self-balancing",
    description: "Classic inverted-pendulum robot using MPU-6050 6-axis IMU, N20 motors, and TB6612FNG driver.",
    projectType: "robot",
    ageRange: "15+",
    difficulty: "4/5",
    level: "advanced",
    sizeClass: "small",
    performanceTier: "pro",
    solderingRequired: true,
    estimatedBuildTime: "5 hours",
    learningOutcomes: ["Complementary/Kalman filtering", "PID balance control", "I2C IMU interfacing"],
    safetyNotes: "Use 3.3V logic or level shifter if swapping to 3.3V MCU.",
    discount_percent: 14,
    tags: ["self-balancing", "mpu6050", "pid", "imu", "robot"],
    items: [
      item("arduino-nano-v3-type-c", 1, "brain", false),
      item("mpu6050-6axis-imu", 1, "sensing", false),
      item("n20-micro-metal-motor-300rpm", 2, "motion", false),
      item("tb6612fng-motor-driver", 1, "driver", false),
      item("65mm-robot-wheel-pair", 1, "frame", false),
      item("18650-liion-2600mah", 2, "power", false),
      item("2s-18650-battery-holder", 1, "power", false),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },

  // === DRONES ===
  {
    id: "large-drone-450-diy-kit",
    name: "Large 450mm Quadcopter Drone Dev Kit (F450)",
    slug: "large-drone-450-diy-kit",
    familySlug: "drone-450",
    description: "Full 450mm quadcopter airframe with 4x A2212 1000KV brushless motors, 4x 30A ESCs, 1045 props, 3S 2200mAh LiPo, MPU-6050 IMU, and ESP32.",
    projectType: "drone",
    ageRange: "16+",
    difficulty: "5/5",
    level: "advanced",
    sizeClass: "large",
    performanceTier: "standard",
    solderingRequired: true,
    estimatedBuildTime: "6-8 hours",
    learningOutcomes: ["Brushless motor & ESC calibration", "Quadcopter flight dynamics", "High-current LiPo power distribution"],
    safetyNotes: "WARNING: Remove all propellers during bench testing! 3S LiPo batteries carry high energy—use a LiPo-safe bag and balance charger.",
    discount_percent: 10,
    tags: ["drone", "quadcopter", "f450", "bldc", "large", "3s"],
    items: [
      item("f450-quadcopter-frame", 1, "frame", false),
      item("a2212-1000kv-bldc", 4, "motion", false),
      item("30a-bldc-esc-bec", 4, "driver", false),
      item("1045-propellers-set", 1, "frame", false),
      item("3s-2200mah-lipo-xt60", 1, "power", false),
      item("xt60-connector-pair", 1, "extras", false),
      item("mpu6050-6axis-imu", 1, "sensing", false),
      item("esp32-devkit-v1", 1, "brain", false),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },

  // === IOT & HOME ===
  {
    id: "weather-station-kit",
    name: "IoT Weather Station Kit (ESP32 + BME280)",
    slug: "weather-station-kit",
    familySlug: "weather-station",
    description: "Measure barometric pressure, temperature, and humidity over Wi-Fi with ESP32 and Bosch BME280.",
    projectType: "iot",
    ageRange: "12+",
    difficulty: "2/5",
    level: "beginner",
    sizeClass: "small",
    performanceTier: "standard",
    solderingRequired: false,
    estimatedBuildTime: "1-2 hours",
    learningOutcomes: ["I2C sensor reading", "Cloud telemetry & dashboards", "Barometric altitude estimation"],
    safetyNotes: "BME280 is strictly 3.3V—connect directly to ESP32 3V3 pin.",
    discount_percent: 12,
    tags: ["weather", "bme280", "esp32", "iot", "temperature"],
    items: [
      item("esp32-devkit-v1", 1, "brain", false, true, "mcu"),
      item("bme280-environmental-sensor", 1, "sensing", false),
      item("830-point-breadboard", 1, "frame", false),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },
  {
    id: "air-quality-gas-monitor-kit",
    name: "Environmental & Gas Leakage Alarm Kit",
    slug: "air-quality-gas-monitor-kit",
    familySlug: "gas-alarm",
    description: "Detect LPG, smoke, and air quality changes with MQ-2, BME280, ESP32, and level shifter.",
    projectType: "home-automation",
    ageRange: "13+",
    difficulty: "3/5",
    level: "intermediate",
    sizeClass: "small",
    performanceTier: "standard",
    solderingRequired: false,
    estimatedBuildTime: "2 hours",
    learningOutcomes: ["Analog gas sensor calibration", "5V heater power budgeting", "IoT alert triggers"],
    safetyNotes: "MQ-2 internal heater gets warm during operation; power from 5V rail.",
    discount_percent: 12,
    tags: ["gas", "smoke", "mq2", "air-quality", "iot", "safety"],
    items: [
      item("esp32-devkit-v1", 1, "brain", false),
      item("mq2-gas-smoke-sensor", 1, "sensing", false),
      item("bme280-environmental-sensor", 1, "sensing", true),
      item("4ch-logic-level-shifter", 1, "extras", false),
      item("830-point-breadboard", 1, "frame", false),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },
  {
    id: "smart-dustbin-kit",
    name: "Touchless Smart Dustbin Kit",
    slug: "smart-dustbin-kit",
    familySlug: "smart-dustbin",
    description: "Automatic lid-opening dustbin using Arduino Uno, HC-SR04 ultrasonic sensor, and SG90 servo.",
    projectType: "home-automation",
    ageRange: "8+",
    difficulty: "1/5",
    level: "beginner",
    sizeClass: "small",
    performanceTier: "basic",
    solderingRequired: false,
    estimatedBuildTime: "1 hour",
    learningOutcomes: ["Ultrasonic proximity triggers", "Servo angle control", "Everyday automation"],
    safetyNotes: "Great first project for school science fairs.",
    discount_percent: 10,
    tags: ["smart-dustbin", "kids", "science-fair", "hc-sr04", "servo"],
    items: [
      item("arduino-uno-r3", 1, "brain", false),
      item("hc-sr04-ultrasonic-sensor", 1, "sensing", false),
      item("sg90-micro-servo", 1, "motion", false),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },
  {
    id: "gps-tracker-kit",
    name: "Portable GPS Tracker Kit (ESP32 + NEO-6M)",
    slug: "gps-tracker-kit",
    familySlug: "gps-tracker",
    description: "Log and stream live GPS coordinates over Wi-Fi/BLE with NEO-6M, ESP32, and 18650 battery.",
    projectType: "iot",
    ageRange: "14+",
    difficulty: "3/5",
    level: "intermediate",
    sizeClass: "small",
    performanceTier: "standard",
    solderingRequired: false,
    estimatedBuildTime: "2-3 hours",
    learningOutcomes: ["UART NMEA GPS parsing", "Portable Li-Ion power", "Geolocation logging"],
    safetyNotes: "Test GPS outdoors with clear sky view for first satellite lock.",
    discount_percent: 12,
    tags: ["gps", "neo-6m", "tracker", "esp32"],
    items: [
      item("esp32-devkit-v1", 1, "brain", false),
      item("neo6m-gps-module", 1, "communication", false),
      item("18650-liion-2600mah", 1, "power", false),
      item("tp4056-type-c-charger", 1, "power", false),
      item("830-point-breadboard", 1, "frame", false),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },

  // === DRAFT KITS (missing parts in catalogue — NOT invented!) ===
  {
    id: "draft-micro-drone-kit",
    name: "Micro Whoop Drone Kit (<100mm)",
    slug: "micro-drone-kit",
    projectType: "drone",
    ageRange: "14+",
    difficulty: "3/5",
    level: "intermediate",
    sizeClass: "micro",
    performanceTier: "basic",
    solderingRequired: true,
    discount_percent: 10,
    tags: ["drone", "micro", "whoop"],
    missing_parts: ["75mm Whoop Frame", "1103 8000KV Brushless Motors (4x)", "AIO 1S-2S Whoop Flight Controller + ESC", "40mm Tri-Blade Propellers", "1S 450mAh LiPo Battery"],
    items: [],
  },
  {
    id: "draft-fpv-drone-5inch",
    name: "5-Inch FPV Freestyle Drone Kit (Medium)",
    slug: "fpv-drone-5inch-kit",
    projectType: "drone",
    ageRange: "16+",
    difficulty: "5/5",
    level: "advanced",
    sizeClass: "medium",
    performanceTier: "pro",
    solderingRequired: true,
    discount_percent: 10,
    tags: ["drone", "fpv", "5inch", "medium"],
    missing_parts: ["5-inch Carbon Fiber Frame (220mm)", "2207 1800KV Brushless Motors (4x)", "F4/F7 Flight Controller + 4-in-1 45A ESC Stack", "5145 Propellers", "5.8GHz FPV Camera + VTX", "4S/6S 1500mAh LiPo"],
    items: [item("xt60-connector-pair", 1, "extras", false)],
  },
  {
    id: "draft-bionic-hand-kit",
    name: "Robotic / Bionic Hand Kit",
    slug: "bionic-hand-kit",
    projectType: "robot",
    ageRange: "13+",
    difficulty: "3/5",
    level: "intermediate",
    sizeClass: "small",
    performanceTier: "standard",
    solderingRequired: false,
    discount_percent: 12,
    tags: ["bionic-hand", "robotic-hand", "servo"],
    missing_parts: ["3D-Printed / Acrylic Articulated Hand Frame", "5x Flex Sensors (or Glove Kit)", "Braided Tendon Cord"],
    items: [
      item("arduino-uno-r3", 1, "brain", false),
      item("sg90-micro-servo", 5, "motion", false),
      item("830-point-breadboard", 1, "frame", false),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },
  {
    id: "draft-robotic-arm-mini",
    name: "4-DOF Mini Robotic Arm Kit",
    slug: "robotic-arm-mini-kit",
    projectType: "robot",
    ageRange: "12+",
    difficulty: "3/5",
    level: "intermediate",
    sizeClass: "small",
    performanceTier: "standard",
    solderingRequired: false,
    discount_percent: 12,
    tags: ["robotic-arm", "servo", "mini"],
    missing_parts: ["4-DOF Acrylic/Aluminum Robotic Arm Bracket Set", "Dual-Axis Joystick Modules (2x)"],
    items: [
      item("arduino-uno-r3", 1, "brain", false),
      item("sg90-micro-servo", 4, "motion", false),
      item("mg995-metal-servo", 1, "motion", true),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },
  {
    id: "draft-rfid-smart-lock",
    name: "Smart Door Lock & RFID Attendance Kit",
    slug: "rfid-smart-lock-kit",
    projectType: "home-automation",
    ageRange: "12+",
    difficulty: "2/5",
    level: "beginner",
    sizeClass: "small",
    performanceTier: "standard",
    solderingRequired: false,
    discount_percent: 12,
    tags: ["rfid", "door-lock", "attendance", "iot"],
    missing_parts: ["MFRC522 RFID Reader + Tags", "4x4 Matrix Keypad", "12V Solenoid Door Lock + 5V Relay Module"],
    items: [
      item("esp32-devkit-v1", 1, "brain", false),
      item("830-point-breadboard", 1, "frame", false),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },
  {
    id: "draft-plant-watering",
    name: "Automated Plant Watering Kit",
    slug: "plant-watering-kit",
    projectType: "home-automation",
    ageRange: "10+",
    difficulty: "2/5",
    level: "beginner",
    sizeClass: "small",
    performanceTier: "basic",
    solderingRequired: false,
    discount_percent: 10,
    tags: ["plant-watering", "soil-moisture", "iot"],
    missing_parts: ["Capacitive Soil Moisture Sensor", "5V Mini Submersible Water Pump + Tubing", "1-Channel 5V Relay Module"],
    items: [
      item("arduino-uno-r3", 1, "brain", false),
      item("jumper-wire-combo-120", 1, "extras", false),
    ],
  },
];

async function run() {
  console.log("Checking catalogue products in Firestore...");
  const prodSnap = await db.collection("products").get();
  const prodIds = new Set(prodSnap.docs.map((d) => d.id));

  const publishedReport = [];
  const draftReport = [];

  for (const k of KITS_CATALOGUE) {
    const missingFromDb = (k.items ?? [])
      .filter((i) => !prodIds.has(i.product_id))
      .map((i) => i.product_id);
    const missingParts = [...(k.missing_parts ?? []), ...missingFromDb];
    const isDraft = missingParts.length > 0 || (k.items ?? []).length === 0;
    const status = isDraft ? "draft" : "published";

    const doc = {
      ...k,
      status,
      is_active: status === "published",
      createdBy: "admin",
      image_url: null,
      missing_parts: missingParts,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await db.collection("kits").doc(k.id).set(doc);

    if (status === "published") publishedReport.push(k.name);
    else draftReport.push({ name: k.name, missingParts });
  }

  console.log(`\nPublished Kits (${publishedReport.length}):`);
  publishedReport.forEach((n) => console.log(`  + ${n}`));

  console.log(`\nDraft Kits (${draftReport.length}) — Missing Parts to Source:`);
  draftReport.forEach((d) => console.log(`  - ${d.name}: [${d.missingParts.join(", ")}]`));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
