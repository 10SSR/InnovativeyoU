import type { DesignSpec } from "./spec-schema";

export const SAMPLE_SPECS: DesignSpec[] = [
  {
    specVersion: 1,
    title: "Obstacle-avoiding robot car",
    summary: "Two-wheel chassis with an Uno controller, L298N driver, front HC-SR04 sensor, and dual 18650 power holder.",
    units: "mm",
    assumptions: [
      "Chassis is a 200 x 120 x 4 mm acrylic plate",
      "Sizes are approximate concept dimensions",
      "Wheels are generic concept shapes (not sold separately yet)",
    ],
    openQuestions: [
      "Do you want an SG90 servo to pan the ultrasonic sensor?",
      "Would you prefer an ESP32 instead of Arduino Uno for Wi-Fi control?",
    ],
    parts: [
      { id: "p1", libraryKey: "chassis_plate", sku: null, label: "Chassis plate", role: "structure", generic: true, size: [200, 4, 120], position: [0, 32, 0], rotation: [0, 0, 0], notes: "Base deck" },
      { id: "p2", libraryKey: "arduino_uno", sku: null, label: "Arduino Uno controller", role: "controller", size: [69, 14, 53], position: [-15, 41, 0], rotation: [0, 0, 0], notes: "Main controller" },
      { id: "p3", libraryKey: "hc_sr04", sku: null, label: "Front ultrasonic sensor", role: "sensor", size: [45, 20, 15], position: [92, 44, 0], rotation: [0, 90, 0], notes: "Facing forward (+X)" },
      { id: "p4", libraryKey: "l298n", sku: null, label: "L298N motor driver", role: "driver", size: [43, 27, 43], position: [40, 47.5, 0], rotation: [0, 0, 0], notes: "Drives both N20 motors" },
      { id: "p5", libraryKey: "holder_18650", sku: null, label: "18650 cell holder", role: "power", size: [76, 21, 22], position: [-65, 44.5, 0], rotation: [0, 90, 0], notes: "Rear battery pack" },
      { id: "p6", libraryKey: "n20_motor", sku: null, label: "Left N20 motor", role: "actuator", size: [34, 12, 12], position: [20, 24, -46], rotation: [0, 90, 0], notes: "" },
      { id: "p7", libraryKey: "n20_motor", sku: null, label: "Right N20 motor", role: "actuator", size: [34, 12, 12], position: [20, 24, 46], rotation: [0, -90, 0], notes: "" },
      { id: "p8", libraryKey: "wheel", sku: null, label: "Left drive wheel", role: "actuator", size: [26, 64, 64], position: [20, 32, -74], rotation: [0, 90, 0], notes: "" },
      { id: "p9", libraryKey: "wheel", sku: null, label: "Right drive wheel", role: "actuator", size: [26, 64, 64], position: [20, 32, 74], rotation: [0, 90, 0], notes: "" },
    ],
    connections: [
      { from: "p2", to: "p1", type: "screw", note: "M3 standoffs" },
      { from: "p3", to: "p2", type: "wire", note: "TRIG/ECHO pins" },
      { from: "p4", to: "p2", type: "wire", note: "PWM speed + direction" },
      { from: "p5", to: "p4", type: "wire", note: "Battery power" },
      { from: "p8", to: "p6", type: "snap", note: "D-shaft press fit" },
      { from: "p9", to: "p7", type: "snap", note: "D-shaft press fit" },
    ],
    animations: [
      { id: "a1", label: "Spin wheels", targets: ["p8", "p9"], kind: "rotate", axis: "z", speed: 1.5 },
    ],
  },
  {
    specVersion: 1,
    title: "Desk IMU & proximity station",
    summary: "Breadboard-mounted ESP32 station with MPU6050 tilt sensor, HC-SR04 distance sensor, and power toggle switch.",
    units: "mm",
    assumptions: [
      "All modules sit on a flat 180 x 90 mm base plate",
      "18650 cell holder supplies portable power",
    ],
    openQuestions: [
      "Should we add an enclosure lid to cover the breadboard?",
    ],
    parts: [
      { id: "s1", libraryKey: "chassis_plate", sku: null, label: "Desk base plate", role: "structure", generic: true, size: [180, 5, 90], position: [0, 2.5, 0], rotation: [0, 0, 0], notes: "Base mount" },
      { id: "s2", libraryKey: "breadboard", sku: null, label: "MB102 breadboard", role: "prototype", size: [165, 9, 55], position: [0, 9.5, -10], rotation: [0, 0, 0], notes: "Prototype area" },
      { id: "s3", libraryKey: "esp32_devkit", sku: null, label: "ESP32 dev board", role: "controller", size: [52, 12, 28], position: [-40, 20, -10], rotation: [0, 0, 0], notes: "Wi-Fi MCU" },
      { id: "s4", libraryKey: "mpu6050", sku: null, label: "MPU6050 IMU", role: "sensor", size: [21, 5, 16], position: [30, 16.5, -10], rotation: [0, 0, 0], notes: "I2C accelerometer/gyro" },
      { id: "s5", libraryKey: "hc_sr04", sku: null, label: "Distance sensor", role: "sensor", size: [45, 20, 15], position: [0, 15, 32], rotation: [0, 0, 0], notes: "Front edge" },
      { id: "s6", libraryKey: "switch", sku: null, label: "Power switch", role: "power", generic: true, size: [20, 16, 12], position: [70, 13, 28], rotation: [0, 0, 0], notes: "Toggle on/off" },
    ],
    connections: [
      { from: "s3", to: "s2", type: "slot", note: "Seated on breadboard" },
      { from: "s4", to: "s3", type: "wire", note: "SDA/SCL I2C" },
      { from: "s5", to: "s3", type: "wire", note: "TRIG/ECHO" },
    ],
    animations: [],
  },
  {
    specVersion: 1,
    title: "Dual-sensor line follower",
    summary: "Compact Raspberry Pi Pico line-following bot with two front IR obstacle/line sensors and servo-mounted beacon.",
    units: "mm",
    assumptions: [
      "Uses two IR sensor modules angled toward the front edge",
      "Compact 150 x 100 mm chassis deck",
    ],
    openQuestions: [
      "Do you need a third centre IR sensor for sharper turns?",
    ],
    parts: [
      { id: "l1", libraryKey: "chassis_plate", sku: null, label: "Compact chassis plate", role: "structure", generic: true, size: [150, 4, 100], position: [0, 20, 0], rotation: [0, 0, 0], notes: "" },
      { id: "l2", libraryKey: "raspberry_pi_pico", sku: null, label: "Raspberry Pi Pico", role: "controller", size: [51, 5, 21], position: [-10, 24.5, 0], rotation: [0, 0, 0], notes: "Controller" },
      { id: "l3", libraryKey: "ir_obstacle", sku: null, label: "Left IR sensor", role: "sensor", size: [32, 8, 14], position: [62, 16, -24], rotation: [0, 0, 0], notes: "Left edge" },
      { id: "l4", libraryKey: "ir_obstacle", sku: null, label: "Right IR sensor", role: "sensor", size: [32, 8, 14], position: [62, 16, 24], rotation: [0, 0, 0], notes: "Right edge" },
      { id: "l5", libraryKey: "sg90_servo", sku: null, label: "SG90 indicator servo", role: "actuator", size: [32, 28, 12], position: [28, 36, 0], rotation: [0, 0, 0], notes: "Top mounted" },
      { id: "l6", libraryKey: "cell_18650", sku: null, label: "18650 battery cell", role: "power", size: [65, 18, 18], position: [-42, 31, 0], rotation: [0, 90, 0], notes: "" },
    ],
    connections: [
      { from: "l3", to: "l2", type: "wire", note: "GPIO input left" },
      { from: "l4", to: "l2", type: "wire", note: "GPIO input right" },
      { from: "l5", to: "l2", type: "wire", note: "PWM signal" },
      { from: "l6", to: "l2", type: "wire", note: "Power rail" },
    ],
    animations: [
      { id: "la1", label: "Sweep servo", targets: ["l5"], kind: "oscillate", axis: "y", speed: 1.2 },
    ],
  },
];
