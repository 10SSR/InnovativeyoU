export interface SimPartDefinition {
  kind: string;
  label: string;
  pins: string[];
  category: "output" | "input" | "actuator" | "sensor" | "display" | "logic";
  defaultPin?: string;
}

export const SIM_PARTS_CATALOG: SimPartDefinition[] = [
  { kind: "led", label: "LED", pins: ["ANODE", "CATHODE"], category: "output", defaultPin: "D13" },
  { kind: "rgb_led", label: "RGB LED", pins: ["R", "G", "B", "GND"], category: "output" },
  { kind: "button", label: "Push Button", pins: ["A", "B"], category: "input", defaultPin: "D2" },
  { kind: "switch", label: "Slide Switch", pins: ["COM", "NO", "NC"], category: "input" },
  { kind: "potentiometer", label: "Potentiometer", pins: ["VCC", "WIPER", "GND"], category: "input", defaultPin: "A0" },
  { kind: "buzzer", label: "Piezo Buzzer", pins: ["POS", "NEG"], category: "output", defaultPin: "D8" },
  { kind: "servo", label: "SG90 Servo", pins: ["VCC", "GND", "SIGNAL"], category: "actuator", defaultPin: "D9" },
  { kind: "dc_motor", label: "DC Motor + Driver", pins: ["IN1", "IN2", "ENA", "VCC", "GND"], category: "actuator" },
  { kind: "stepper", label: "Stepper Motor", pins: ["IN1", "IN2", "IN3", "IN4"], category: "actuator" },
  { kind: "seven_seg", label: "7-Segment Display", pins: ["A", "B", "C", "D", "E", "F", "G", "COM"], category: "display" },
  { kind: "lcd_16x2", label: "LCD 16x2", pins: ["VCC", "GND", "SDA", "SCL"], category: "display" },
  { kind: "oled_ssd1306", label: "OLED SSD1306", pins: ["VCC", "GND", "SCL", "SDA"], category: "display" },
  { kind: "hc_sr04", label: "Ultrasonic HC-SR04", pins: ["VCC", "TRIG", "ECHO", "GND"], category: "sensor" },
  { kind: "pir", label: "PIR Motion Sensor", pins: ["VCC", "OUT", "GND"], category: "sensor" },
  { kind: "ir_receiver", label: "IR Receiver", pins: ["VCC", "DATA", "GND"], category: "sensor" },
  { kind: "dht11", label: "DHT11/22 Temp & Humidity", pins: ["VCC", "DATA", "GND"], category: "sensor" },
  { kind: "ldr", label: "LDR Photoresistor", pins: ["VCC", "OUT", "GND"], category: "sensor" },
  { kind: "relay", label: "Relay Module", pins: ["VCC", "IN", "GND"], category: "actuator" },
  { kind: "shift_register", label: "74HC595 Shift Register", pins: ["DATA", "CLK", "LATCH", "VCC", "GND"], category: "logic" },
  { kind: "i2c_sensor", label: "Generic I2C/SPI Sensor", pins: ["VCC", "GND", "SDA", "SCL"], category: "sensor" },
];

/**
 * Standard hobby servo (SG90): 1000 us -> 0 deg, 1500 us -> 90 deg, 2000 us -> 180 deg.
 */
export function computeServoAngleFromPulseUs(pulseUs: number): number {
  const clamped = Math.min(2000, Math.max(1000, pulseUs));
  return Math.round(((clamped - 1000) / 1000) * 180);
}

/**
 * HC-SR04 echo pulse width in microseconds for a given distance in cm.
 * Speed of sound ~343 m/s => round-trip time = distanceCm * 58.31 us.
 */
export function computeHcSr04EchoUs(distanceCm: number): number {
  const clamped = Math.min(400, Math.max(2, distanceCm));
  return Math.round(clamped * 58.31);
}
