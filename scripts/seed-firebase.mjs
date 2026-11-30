/**
 * Seed Firestore with 11 categories, 40 starter products, electrical profiles, 4 kits,
 * search synonyms, coupons, and default site_config.
 *
 * Usage: npm run seed:firebase
 */
import fs from "node:fs";
import path from "node:path";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

// Minimal .env.local loader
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
  console.error("Missing FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, or FIREBASE_PRIVATE_KEY in .env.local");
  process.exit(1);
}

initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
const db = getFirestore();

const categories = [
  { id: "microcontrollers", name: "Microcontrollers", slug: "microcontrollers", description: "Arduino, ESP32, Raspberry Pi, and STM32 development boards.", sort_order: 1 },
  { id: "sensors", name: "Sensors", slug: "sensors", description: "Ultrasonic, IMU, gas, temperature, IR, and environmental sensors.", sort_order: 2 },
  { id: "motors", name: "Motors", slug: "motors", description: "BO geared motors, N20 micro metal motors, servos, and BLDC motors.", sort_order: 3 },
  { id: "motor-drivers", name: "Motor Drivers & Controllers", slug: "motor-drivers", description: "H-bridge drivers, MOSFET boards, and brushless ESCs.", sort_order: 4 },
  { id: "batteries-power", name: "Batteries, Chargers & Power", slug: "batteries-power", description: "Li-Ion 18650, LiPo packs, BMS, buck converters, and chargers.", sort_order: 5 },
  { id: "wires-connectors", name: "Wires, Connectors & Switches", slug: "wires-connectors", description: "Jumper wires, XT60, JST connectors, and toggle switches.", sort_order: 6 },
  { id: "drone-parts", name: "Drone Parts", slug: "drone-parts", description: "Frames, propellers, flight controllers, and brushless combos.", sort_order: 7 },
  { id: "communication", name: "Communication Modules", slug: "communication", description: "Wi-Fi, Bluetooth, GPS, LoRa, and NRF24L01 RF modules.", sort_order: 8 },
  { id: "robotics-mechanical", name: "Robotics & Mechanical Parts", slug: "robotics-mechanical", description: "Chassis plates, wheels, caster wheels, brackets, and couplings.", sort_order: 9 },
  { id: "pcb-prototyping", name: "PCB & Prototyping", slug: "pcb-prototyping", description: "Breadboards, perfboards, level shifters, and header strips.", sort_order: 10 },
  { id: "tools-soldering", name: "Tools, Testing & Soldering", slug: "tools-soldering", description: "Soldering irons, multimeters, logic analyzers, and wire strippers.", sort_order: 11 },
];

const electricalBySlug = {
  "arduino-uno-r3": { component_role: "mcu", operating_voltage_min: 7, operating_voltage_max: 12, logic_level_v: 5.0, max_current_ma: 500, typical_current_ma: 50, stall_current_ma: null, supply_max_current_ma: 500, interfaces: ["GPIO", "PWM", "I2C", "SPI", "UART", "ADC"], pins_required: 0, gpio_count: 20, i2c_addresses: [], requires_flyback_diode: false, notes: "5V logic; 5V pin max ~500mA via USB.", verification_status: "verified" },
  "esp32-devkit-v1": { component_role: "mcu", operating_voltage_min: 4.75, operating_voltage_max: 5.25, logic_level_v: 3.3, max_current_ma: 500, typical_current_ma: 160, stall_current_ma: null, supply_max_current_ma: 500, interfaces: ["GPIO", "PWM", "I2C", "SPI", "UART", "ADC", "WIFI", "BLE"], pins_required: 0, gpio_count: 22, i2c_addresses: [], requires_flyback_diode: false, notes: "3.3V logic ONLY; GPIO pins are NOT 5V tolerant.", verification_status: "verified" },
  "arduino-nano-v3-type-c": { component_role: "mcu", operating_voltage_min: 7, operating_voltage_max: 12, logic_level_v: 5.0, max_current_ma: 450, typical_current_ma: 35, stall_current_ma: null, supply_max_current_ma: 450, interfaces: ["GPIO", "PWM", "I2C", "SPI", "UART", "ADC"], pins_required: 0, gpio_count: 20, i2c_addresses: [], requires_flyback_diode: false, notes: "5V logic; compact ATmega328P.", verification_status: "verified" },
  "raspberry-pi-pico-w": { component_role: "mcu", operating_voltage_min: 1.8, operating_voltage_max: 5.5, logic_level_v: 3.3, max_current_ma: 300, typical_current_ma: 90, stall_current_ma: null, supply_max_current_ma: 300, interfaces: ["GPIO", "PWM", "I2C", "SPI", "UART", "ADC", "WIFI"], pins_required: 0, gpio_count: 26, i2c_addresses: [], requires_flyback_diode: false, notes: "3.3V logic ONLY.", verification_status: "verified" },
  "esp8266-nodemcu-v3": { component_role: "mcu", operating_voltage_min: 4.5, operating_voltage_max: 5.5, logic_level_v: 3.3, max_current_ma: 350, typical_current_ma: 80, stall_current_ma: null, supply_max_current_ma: 300, interfaces: ["GPIO", "PWM", "I2C", "SPI", "UART", "WIFI"], pins_required: 0, gpio_count: 11, i2c_addresses: [], requires_flyback_diode: false, notes: "3.3V logic ONLY.", verification_status: "verified" },
  "hc-sr04-ultrasonic-sensor": { component_role: "sensor", operating_voltage_min: 4.5, operating_voltage_max: 5.5, logic_level_v: 5.0, max_current_ma: 15, typical_current_ma: 15, stall_current_ma: null, supply_max_current_ma: null, interfaces: ["GPIO"], pins_required: 2, gpio_count: null, i2c_addresses: [], requires_flyback_diode: false, notes: "Requires 5V VCC and Echo divider for 3.3V MCUs.", verification_status: "verified" },
  "ir-obstacle-sensor": { component_role: "sensor", operating_voltage_min: 3.3, operating_voltage_max: 5.0, logic_level_v: 3.3, max_current_ma: 25, typical_current_ma: 20, stall_current_ma: null, supply_max_current_ma: null, interfaces: ["GPIO"], pins_required: 1, gpio_count: null, i2c_addresses: [], requires_flyback_diode: false, notes: "Works at 3.3V to 5V.", verification_status: "verified" },
  "dht22-temp-humidity-sensor": { component_role: "sensor", operating_voltage_min: 3.3, operating_voltage_max: 5.5, logic_level_v: 3.3, max_current_ma: 2.5, typical_current_ma: 1.5, stall_current_ma: null, supply_max_current_ma: null, interfaces: ["GPIO"], pins_required: 1, gpio_count: null, i2c_addresses: [], requires_flyback_diode: false, notes: "Single-wire digital.", verification_status: "verified" },
  "mpu6050-6axis-imu": { component_role: "sensor", operating_voltage_min: 3.3, operating_voltage_max: 5.0, logic_level_v: 3.3, max_current_ma: 5, typical_current_ma: 3.8, stall_current_ma: null, supply_max_current_ma: null, interfaces: ["I2C"], pins_required: 2, gpio_count: null, i2c_addresses: ["0x68", "0x69"], requires_flyback_diode: false, notes: "Onboard 3.3V LDO; I2C at 3.3V.", verification_status: "verified" },
  "mq2-gas-smoke-sensor": { component_role: "sensor", operating_voltage_min: 4.8, operating_voltage_max: 5.2, logic_level_v: 5.0, max_current_ma: 180, typical_current_ma: 150, stall_current_ma: null, supply_max_current_ma: null, interfaces: ["ADC", "GPIO"], pins_required: 1, gpio_count: null, i2c_addresses: [], requires_flyback_diode: false, notes: "Internal heater draws ~150mA at 5V.", verification_status: "verified" },
  "bme280-environmental-sensor": { component_role: "sensor", operating_voltage_min: 1.8, operating_voltage_max: 3.6, logic_level_v: 3.3, max_current_ma: 1, typical_current_ma: 0.7, stall_current_ma: null, supply_max_current_ma: null, interfaces: ["I2C", "SPI"], pins_required: 2, gpio_count: null, i2c_addresses: ["0x76", "0x77"], requires_flyback_diode: false, notes: "Strictly 3.3V.", verification_status: "verified" },
  "bo-geared-motor-150rpm": { component_role: "motor", operating_voltage_min: 3.0, operating_voltage_max: 12.0, logic_level_v: null, max_current_ma: 250, typical_current_ma: 150, stall_current_ma: 800, supply_max_current_ma: null, interfaces: ["MOTOR_DC"], pins_required: 0, gpio_count: null, i2c_addresses: [], requires_flyback_diode: true, notes: "Requires motor driver.", verification_status: "unverified" },
  "sg90-micro-servo": { component_role: "actuator", operating_voltage_min: 4.8, operating_voltage_max: 6.0, logic_level_v: 3.3, max_current_ma: 550, typical_current_ma: 220, stall_current_ma: 650, supply_max_current_ma: null, interfaces: ["PWM"], pins_required: 1, gpio_count: null, i2c_addresses: [], requires_flyback_diode: false, notes: "Stall ~650mA.", verification_status: "unverified" },
  "n20-micro-metal-motor-300rpm": { component_role: "motor", operating_voltage_min: 3.0, operating_voltage_max: 9.0, logic_level_v: null, max_current_ma: 450, typical_current_ma: 180, stall_current_ma: 1200, supply_max_current_ma: null, interfaces: ["MOTOR_DC"], pins_required: 0, gpio_count: null, i2c_addresses: [], requires_flyback_diode: true, notes: "Requires motor driver.", verification_status: "unverified" },
  "mg995-metal-servo": { component_role: "actuator", operating_voltage_min: 4.8, operating_voltage_max: 7.2, logic_level_v: 3.3, max_current_ma: 1200, typical_current_ma: 500, stall_current_ma: 1500, supply_max_current_ma: null, interfaces: ["PWM"], pins_required: 1, gpio_count: null, i2c_addresses: [], requires_flyback_diode: false, notes: "Use external 5V-6V supply.", verification_status: "unverified" },
  "l298n-motor-driver": { component_role: "motor_driver", operating_voltage_min: 5.0, operating_voltage_max: 35.0, logic_level_v: 5.0, max_current_ma: 2000, typical_current_ma: 100, stall_current_ma: null, supply_max_current_ma: 2000, interfaces: ["GPIO", "PWM", "MOTOR_DC"], pins_required: 6, gpio_count: null, i2c_addresses: [], requires_flyback_diode: false, notes: "Built-in flyback diodes.", verification_status: "verified" },
  "tb6612fng-motor-driver": { component_role: "motor_driver", operating_voltage_min: 2.7, operating_voltage_max: 13.5, logic_level_v: 3.3, max_current_ma: 1200, typical_current_ma: 20, stall_current_ma: null, supply_max_current_ma: 1200, interfaces: ["GPIO", "PWM", "MOTOR_DC"], pins_required: 6, gpio_count: null, i2c_addresses: [], requires_flyback_diode: false, notes: "Logic 2.7-5.5V (works with 3.3V ESP32).", verification_status: "verified" },
  "18650-liion-2600mah": { component_role: "battery", operating_voltage_min: 3.0, operating_voltage_max: 4.2, logic_level_v: null, max_current_ma: null, typical_current_ma: null, stall_current_ma: null, supply_max_current_ma: 5000, interfaces: ["POWER"], pins_required: 0, gpio_count: null, i2c_addresses: [], requires_flyback_diode: false, notes: "Use BMS/TP4056.", verification_status: "verified" },
  "3s-2200mah-lipo-xt60": { component_role: "battery", operating_voltage_min: 9.9, operating_voltage_max: 12.6, logic_level_v: null, max_current_ma: null, typical_current_ma: null, stall_current_ma: null, supply_max_current_ma: 55000, interfaces: ["POWER"], pins_required: 0, gpio_count: null, i2c_addresses: [], requires_flyback_diode: false, notes: "3S LiPo 11.1V nominal.", verification_status: "verified" },
  "lm2596-buck-converter": { component_role: "power_supply", operating_voltage_min: 4.0, operating_voltage_max: 35.0, logic_level_v: null, max_current_ma: null, typical_current_ma: null, stall_current_ma: null, supply_max_current_ma: 2000, interfaces: ["POWER"], pins_required: 0, gpio_count: null, i2c_addresses: [], requires_flyback_diode: false, notes: "Step-down buck regulator.", verification_status: "verified" },
  "4ch-logic-level-shifter": { component_role: "passive", operating_voltage_min: 1.8, operating_voltage_max: 5.5, logic_level_v: 3.3, max_current_ma: 50, typical_current_ma: 1, stall_current_ma: null, supply_max_current_ma: null, interfaces: ["I2C", "GPIO"], pins_required: 0, gpio_count: null, i2c_addresses: [], requires_flyback_diode: false, notes: "Bridges 3.3V and 5V logic.", verification_status: "verified" },
};

const rawProducts = [
  ["IYOU-MCU-001", "Arduino Uno R3 (ATmega328P DIP)", "arduino-uno-r3", "Arduino Compatible", "Classic 5V 16MHz microcontroller board with USB-B cable.", "microcontrollers", 49900, 64900, 45, ["arduino", "uno", "atmega328p", "5v"]],
  ["IYOU-MCU-002", "ESP32-WROOM-32 DevKit V1 (30-Pin)", "esp32-devkit-v1", "Espressif", "Dual-core 240MHz Wi-Fi + Bluetooth BLE microcontroller (3.3V logic).", "microcontrollers", 42900, 54900, 60, ["esp32", "wifi", "bluetooth", "iot", "3.3v"]],
  ["IYOU-MCU-003", "Arduino Nano V3.0 (Type-C)", "arduino-nano-v3-type-c", "Arduino Compatible", "Compact breadboard-friendly 5V ATmega328P board with USB Type-C.", "microcontrollers", 34900, 44900, 52, ["arduino", "nano", "5v"]],
  ["IYOU-MCU-004", "Raspberry Pi Pico W (RP2040 + Wi-Fi)", "raspberry-pi-pico-w", "Raspberry Pi", "Dual-core Arm Cortex-M0+ with onboard 2.4GHz Wi-Fi.", "microcontrollers", 64900, 74900, 30, ["rp2040", "pico", "wifi", "3.3v"]],
  ["IYOU-MCU-005", "ESP8266 NodeMCU V3 CH340", "esp8266-nodemcu-v3", "Ai-Thinker", "Budget-friendly Wi-Fi microcontroller for simple IoT nodes.", "microcontrollers", 26900, 34900, 40, ["esp8266", "nodemcu", "wifi"]],
  ["IYOU-SEN-001", "HC-SR04 Ultrasonic Distance Sensor", "hc-sr04-ultrasonic-sensor", "Generic", "Non-contact 2cm to 400cm ultrasonic ranging module (5V).", "sensors", 8900, 12900, 120, ["ultrasonic", "hc-sr04", "distance", "sonar"]],
  ["IYOU-SEN-002", "IR Obstacle Avoidance Sensor Module", "ir-obstacle-sensor", "Generic", "Digital infrared proximity sensor with potentiometer threshold.", "sensors", 4900, 7900, 150, ["ir", "infrared", "line", "obstacle"]],
  ["IYOU-SEN-003", "DHT22 Digital Temp & Humidity Sensor", "dht22-temp-humidity-sensor", "Aosong", "High-accuracy temperature and relative humidity sensor (3.3V-5V).", "sensors", 24900, 32900, 55, ["dht22", "temperature", "humidity"]],
  ["IYOU-SEN-004", "MPU-6050 6-Axis Gyro + Accelerometer", "mpu6050-6axis-imu", "InvenSense", "I2C 3-axis gyroscope and 3-axis accelerometer.", "sensors", 17900, 24900, 65, ["mpu6050", "imu", "gyro", "i2c"]],
  ["IYOU-SEN-005", "MQ-2 Flammable Gas & Smoke Sensor", "mq2-gas-smoke-sensor", "Hanwei", "Detects LPG, propane, methane, hydrogen, and smoke (5V heater).", "sensors", 14900, 19900, 48, ["mq2", "gas", "smoke", "lpg"]],
  ["IYOU-SEN-006", "BME280 Pressure, Temp & Humidity Sensor", "bme280-environmental-sensor", "Bosch", "Precision I2C/SPI barometric pressure, temp, and humidity sensor (3.3V).", "sensors", 39900, 49900, 25, ["bme280", "pressure", "i2c", "3.3v"]],
  ["IYOU-MOT-001", "BO Geared DC Motor 150 RPM (Dual Shaft)", "bo-geared-motor-150rpm", "Generic", "Lightweight plastic-geared 3-12V DC motor for small robotics.", "motors", 7900, 11900, 140, ["bo motor", "dc motor", "geared motor", "robot"]],
  ["IYOU-MOT-002", "SG90 9g Micro Servo Motor", "sg90-micro-servo", "TowerPro Compatible", "180-degree PWM micro servo motor (4.8V-6V).", "motors", 11900, 15900, 110, ["sg90", "servo", "pwm"]],
  ["IYOU-MOT-003", "N20 Micro Metal Gear Motor 6V 300 RPM", "n20-micro-metal-motor-300rpm", "Generic", "High-torque miniature metal gearmotor for compact competition bots.", "motors", 29900, 39900, 42, ["n20", "metal gear", "dc motor"]],
  ["IYOU-MOT-004", "MG995 High-Torque Metal Gear Servo", "mg995-metal-servo", "TowerPro Compatible", "Standard-size metal-gear servo with up to 10 kg-cm stall torque.", "motors", 34900, 44900, 36, ["mg995", "servo", "robotic arm"]],
  ["IYOU-DRV-001", "L298N Dual H-Bridge Motor Driver Module", "l298n-motor-driver", "ST Compatible", "Classic dual DC / stepper motor driver up to 2A per channel.", "motor-drivers", 16900, 22900, 85, ["l298n", "motor driver", "h-bridge"]],
  ["IYOU-DRV-002", "TB6612FNG Dual DC Motor Driver Breakout", "tb6612fng-motor-driver", "Toshiba", "High-efficiency MOSFET dual motor driver (2.7V-5.5V logic).", "motor-drivers", 24900, 32900, 44, ["tb6612fng", "motor driver", "3.3v"]],
  ["IYOU-DRV-003", "A4988 Stepper Motor Driver with Heatsink", "a4988-stepper-driver", "Allegro", "Microstepping bipolar stepper driver up to 2A per coil.", "motor-drivers", 13900, 18900, 50, ["a4988", "stepper", "cnc"]],
  ["IYOU-DRV-004", "30A Brushless ESC with 5V 2A BEC", "30a-bldc-esc-bec", "SimonK", "Electronic speed controller for 2S-3S LiPo brushless drone motors.", "motor-drivers", 54900, 69900, 28, ["esc", "30a", "bldc", "drone"]],
  ["IYOU-PWR-001", "18650 Li-Ion Cell 3.7V 2600mAh", "18650-liion-2600mah", "INR18650", "Rechargeable 3.7V lithium-ion cell for portable robotics.", "batteries-power", 24900, 31900, 80, ["18650", "battery", "li-ion"]],
  ["IYOU-PWR-002", "2S 18650 Battery Holder with Leads", "2s-18650-battery-holder", "Generic", "Series 7.4V dual 18650 holder with wire leads.", "batteries-power", 6900, 9900, 95, ["18650", "holder", "7.4v"]],
  ["IYOU-PWR-003", "TP4056 1A Li-Ion Charger (Type-C)", "tp4056-type-c-charger", "Generic", "5V USB Type-C single-cell Li-Ion charger with protection.", "batteries-power", 4900, 7900, 130, ["tp4056", "charger", "bms"]],
  ["IYOU-PWR-004", "LM2596 DC-DC Buck Converter", "lm2596-buck-converter", "TI Compatible", "Adjustable step-down voltage regulator (4V-35V to 1.25V-30V).", "batteries-power", 8900, 12900, 90, ["lm2596", "buck", "regulator"]],
  ["IYOU-PWR-005", "3S 11.1V 2200mAh 25C LiPo Battery (XT60)", "3s-2200mah-lipo-xt60", "Generic", "High-discharge 3S LiPo battery for quadcopters and rovers.", "batteries-power", 149900, 189900, 18, ["lipo", "3s", "11.1v", "drone"]],
  ["IYOU-WIR-001", "Jumper Wire Combo (120 pcs)", "jumper-wire-combo-120", "Generic", "40x M-M, 40x M-F, 40x F-F 20cm dupont cables.", "wires-connectors", 12900, 17900, 160, ["jumper", "dupont", "wires"]],
  ["IYOU-WIR-002", "XT60 Male + Female Connector Pair (2 Pairs)", "xt60-connector-pair", "Amass", "High-current gold-plated bullet connectors rated up to 60A.", "wires-connectors", 11900, 15900, 70, ["xt60", "connector", "lipo"]],
  ["IYOU-WIR-003", "SPST Rocker Power Switch (Pack of 5)", "spst-rocker-switch-5pk", "Generic", "Panel-mount ON/OFF rocker switch for robot battery cut-off.", "wires-connectors", 7900, 10900, 85, ["switch", "rocker", "power"]],
  ["IYOU-DRN-001", "A2212 1000KV Brushless Outrunner Motor", "a2212-1000kv-bldc", "Generic", "Classic 1000KV brushless motor for 450-size quadcopters.", "drone-parts", 59900, 74900, 32, ["a2212", "1000kv", "bldc", "drone"]],
  ["IYOU-DRN-002", "1045 Propellers (2x CW + 2x CCW)", "1045-propellers-set", "Generic", "10x4.5 inch ABS balanced propellers with adapter rings.", "drone-parts", 14900, 19900, 50, ["1045", "propeller", "drone"]],
  ["IYOU-DRN-003", "F450 Quadcopter Frame with Integrated PCB", "f450-quadcopter-frame", "Generic", "450mm glass-fiber + nylon quadcopter frame with PCB.", "drone-parts", 119900, 149900, 16, ["f450", "frame", "quadcopter"]],
  ["IYOU-COM-001", "HC-05 Bluetooth Serial Transceiver", "hc05-bluetooth-module", "Generic", "Classic SPP Bluetooth 2.0 UART module.", "communication", 24900, 32900, 55, ["hc-05", "bluetooth", "uart"]],
  ["IYOU-COM-002", "NEO-6M GPS Module with Ceramic Antenna", "neo6m-gps-module", "u-blox", "UART GPS receiver with EEPROM and backup battery.", "communication", 49900, 64900, 28, ["gps", "neo-6m", "uart"]],
  ["IYOU-COM-003", "NRF24L01+ 2.4GHz Wireless Transceiver", "nrf24l01-rf-module", "Nordic", "Low-power SPI 2.4GHz transceiver (3.3V VCC strictly).", "communication", 11900, 16900, 75, ["nrf24l01", "rf", "spi", "3.3v"]],
  ["IYOU-ROB-001", "2WD Acrylic Smart Robot Car Chassis Kit", "2wd-robot-chassis-kit", "Generic", "Laser-cut acrylic chassis with 2x BO motors, wheels, and caster.", "robotics-mechanical", 39900, 54900, 40, ["2wd", "chassis", "robot"]],
  ["IYOU-ROB-002", "65mm Rubber Robot Wheel (Pair)", "65mm-robot-wheel-pair", "Generic", "High-grip rubber tire wheels compatible with BO motor shafts.", "robotics-mechanical", 9900, 13900, 90, ["wheel", "65mm", "bo motor"]],
  ["IYOU-ROB-003", "HC-SR04 Ultrasonic Sensor Mounting Bracket", "hcsr04-mounting-bracket", "Generic", "Acrylic L-bracket for mounting HC-SR04 cleanly.", "robotics-mechanical", 3900, 5900, 100, ["bracket", "hc-sr04", "mount"]],
  ["IYOU-PCB-001", "830-Point Solderless Breadboard (MB-102)", "830-point-breadboard", "Generic", "Full-size 830 tie-point breadboard with dual power rails.", "pcb-prototyping", 11900, 15900, 110, ["breadboard", "830", "prototyping"]],
  ["IYOU-PCB-002", "4-Ch Bi-Directional I2C Logic Level Shifter", "4ch-logic-level-shifter", "BSS138", "Safely interfaces 3.3V MCUs (ESP32/Pico) with 5V sensors.", "pcb-prototyping", 5900, 8900, 95, ["level shifter", "3.3v", "5v", "i2c"]],
  ["IYOU-TOL-001", "60W Temperature-Controlled Soldering Iron Kit", "60w-soldering-iron-kit", "Generic", "Adjustable 200-450°C soldering iron with stand and 5 tips.", "tools-soldering", 69900, 89900, 24, ["soldering", "iron", "tools"]],
  ["IYOU-TOL-002", "Digital Multimeter (AC/DC, Continuity)", "digital-multimeter-basic", "Generic", "Pocket multimeter with continuity buzzer and 10A DC range.", "tools-soldering", 39900, 49900, 35, ["multimeter", "testing", "voltage"]],
];

async function seed() {
  console.log("Seeding Firestore...");

  for (const cat of categories) {
    await db.collection("categories").doc(cat.id).set(cat);
  }

  for (const [sku, name, slug, brand, shortDesc, catId, price, mrp, stock, tags] of rawProducts) {
    await db.collection("products").doc(slug).set({
      id: slug,
      sku,
      name,
      slug,
      brand,
      short_description: shortDesc,
      description: shortDesc,
      category_id: catId,
      price_paise: price,
      mrp_paise: mrp,
      gst_rate: 18,
      stock_qty: stock,
      is_active: true,
      tags,
      applications: ["Prototyping", "Robotics & IoT"],
      product_images: [],
      product_specs: [],
      product_documents: [],
      product_electrical: electricalBySlug[slug] ?? null,
      created_at: new Date().toISOString(),
    });
  }

  const kits = [
    {
      id: "arduino-beginner-kit",
      name: "Arduino Beginner Kit",
      slug: "arduino-beginner-kit",
      description: "Everything needed to learn digital I/O, PWM, sensors, and servos with Arduino Uno R3.",
      difficulty: "1/5",
      level: "beginner",
      discount_percent: 12,
      image_url: null,
      is_active: true,
      items: [
        { id: "k1-1", product_id: "arduino-uno-r3", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
        { id: "k1-2", product_id: "830-point-breadboard", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
        { id: "k1-3", product_id: "jumper-wire-combo-120", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
        { id: "k1-4", product_id: "hc-sr04-ultrasonic-sensor", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
        { id: "k1-5", product_id: "sg90-micro-servo", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
      ],
    },
    {
      id: "esp32-iot-kit",
      name: "ESP32 IoT Starter Kit",
      slug: "esp32-iot-kit",
      description: "Build Wi-Fi & BLE smart sensors with ESP32, DHT22, and level shifting.",
      difficulty: "2/5",
      level: "beginner",
      discount_percent: 12,
      image_url: null,
      is_active: true,
      items: [
        { id: "k2-1", product_id: "esp32-devkit-v1", quantity: 1, is_optional: false, is_swappable: true, swap_group: "mcu" },
        { id: "k2-2", product_id: "830-point-breadboard", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
        { id: "k2-3", product_id: "jumper-wire-combo-120", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
        { id: "k2-4", product_id: "dht22-temp-humidity-sensor", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
        { id: "k2-5", product_id: "4ch-logic-level-shifter", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
      ],
    },
    {
      id: "obstacle-avoiding-robot-kit",
      name: "Obstacle-Avoiding Robot Kit",
      slug: "obstacle-avoiding-robot-kit",
      description: "Complete 2WD autonomous robot with Arduino Uno, HC-SR04, SG90 pan servo, and L298N.",
      difficulty: "2/5",
      level: "intermediate",
      discount_percent: 15,
      image_url: null,
      is_active: true,
      items: [
        { id: "k3-1", product_id: "arduino-uno-r3", quantity: 1, is_optional: false, is_swappable: true, swap_group: "mcu" },
        { id: "k3-2", product_id: "2wd-robot-chassis-kit", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
        { id: "k3-3", product_id: "l298n-motor-driver", quantity: 1, is_optional: false, is_swappable: true, swap_group: "driver" },
        { id: "k3-4", product_id: "hc-sr04-ultrasonic-sensor", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
        { id: "k3-5", product_id: "sg90-micro-servo", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
      ],
    },
    {
      id: "line-following-robot-kit",
      name: "Line-Following Robot Kit",
      slug: "line-following-robot-kit",
      description: "Fast 2WD line-following robot with IR sensors, BO motors, and swappable motor driver.",
      difficulty: "2/5",
      level: "intermediate",
      discount_percent: 15,
      image_url: null,
      is_active: true,
      items: [
        { id: "k4-1", product_id: "arduino-uno-r3", quantity: 1, is_optional: false, is_swappable: true, swap_group: "mcu" },
        { id: "k4-2", product_id: "2wd-robot-chassis-kit", quantity: 1, is_optional: false, is_swappable: false, swap_group: null },
        { id: "k4-3", product_id: "l298n-motor-driver", quantity: 1, is_optional: false, is_swappable: true, swap_group: "driver" },
        { id: "k4-4", product_id: "ir-obstacle-sensor", quantity: 3, is_optional: false, is_swappable: false, swap_group: null },
      ],
    },
  ];

  for (const kit of kits) {
    await db.collection("kits").doc(kit.id).set(kit);
  }

  const synonyms = [
    ["uno", ["arduino uno", "atmega328p"]],
    ["dc motor", ["geared motor", "bo motor"]],
    ["wifi", ["esp32", "esp8266", "wireless"]],
    ["ultrasonic", ["hc-sr04", "distance sensor"]],
    ["lipo", ["lithium polymer", "drone battery"]],
    ["motor driver", ["l298n", "tb6612fng", "h-bridge"]],
  ];
  for (const [term, list] of synonyms) {
    await db.collection("search_synonyms").doc(term).set({ term, synonyms: list });
  }

  await db.collection("coupons").doc("MAKER10").set({
    code: "MAKER10",
    discount_type: "percent",
    discount_value: 10,
    min_order_paise: 50000,
    max_discount_paise: 30000,
    is_active: true,
    used_count: 0,
  });

  await db.collection("site_config").doc("store_info").set({
    name: "InnovativeyoU",
    gstin: "29AABCI0000A1Z5 (Placeholder)",
    state: "Karnataka",
    support_email: "support@innovativeyou.in",
  });
  await db.collection("site_config").doc("ai_quotas").set({
    guest_daily: 5,
    free_daily: 25,
    premium_daily: 150,
  });

  console.log("Seeded 11 categories, 40 products, 4 kits, synonyms, coupons, and config.");
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
