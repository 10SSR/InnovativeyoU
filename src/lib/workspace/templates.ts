export interface ProjectTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  defaultRequirements: {
    category: "size" | "weight" | "runtime" | "budget" | "environment" | "quantity";
    label: string;
    targetValue: string;
    unit: string;
  }[];
  suggestedSlugs: string[];
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: "blank",
    name: "Blank Project",
    category: "robotics",
    description: "Start from scratch with the 20-stage hardware lifecycle.",
    defaultRequirements: [],
    suggestedSlugs: [],
  },
  {
    id: "obstacle-robot",
    name: "Obstacle-Avoiding Robot",
    category: "robotics",
    description: "2WD/4WD rover with ultrasonic sensing and dual H-bridge motor control.",
    defaultRequirements: [
      { category: "runtime", label: "Continuous drive runtime", targetValue: "45", unit: "min" },
      { category: "environment", label: "Operating surface", targetValue: "Indoor flat", unit: "" },
    ],
    suggestedSlugs: [
      "uno-r3-compatible-board-ch340",
      "hc-sr04-ultrasonic-sensor",
      "l298n-motor-driver",
    ],
  },
  {
    id: "weather-station",
    name: "Weather Station",
    category: "iot",
    description: "ESP32-based temperature/humidity logger with OLED status display.",
    defaultRequirements: [
      { category: "runtime", label: "Sample interval", targetValue: "60", unit: "s" },
      { category: "environment", label: "Enclosure", targetValue: "Sheltered outdoor", unit: "" },
    ],
    suggestedSlugs: [
      "esp32-devkit-v1",
      "dht11-sensor-module",
      "ssd1306-oled-096-i2c",
    ],
  },
  {
    id: "smart-plant-monitor",
    name: "Smart Plant Monitor",
    category: "automation",
    description: "Automated soil moisture sensing with pump/relay actuation.",
    defaultRequirements: [
      { category: "runtime", label: "Check cycle", targetValue: "15", unit: "min" },
    ],
    suggestedSlugs: ["esp32-devkit-v1"],
  },
  {
    id: "rc-car",
    name: "RC Car",
    category: "robotics",
    description: "Wireless-controlled rover with motor driver and steering servo.",
    defaultRequirements: [
      { category: "runtime", label: "Drive time per charge", targetValue: "30", unit: "min" },
    ],
    suggestedSlugs: [
      "esp32-devkit-v1",
      "l298n-motor-driver",
      "sg90-micro-servo",
    ],
  },
];

export function getProjectTemplate(id: string | null | undefined): ProjectTemplate {
  return PROJECT_TEMPLATES.find((t) => t.id === id) ?? PROJECT_TEMPLATES[0]!;
}
