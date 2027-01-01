import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Engineering Guides",
  description: "Practical wiring, motor driver, and embedded systems guides for makers.",
};

const guides = [
  {
    title: "How to Wire an ESP32 (3.3V) with a Motor Driver Safely",
    tag: "Robotics & Safety",
    summary:
      "Why TB6612FNG is preferred over L298N for 3.3V ESP32 boards, how to share common ground, and why motor power must never come from the ESP32 5V pin.",
    steps: [
      "Power the motor driver VM rail directly from your battery pack — never from the ESP32 5V/3V3 pins.",
      "Supply VCC (logic power) on TB6612FNG with 3.3V from the ESP32 so logic thresholds match 3.3V GPIOs cleanly.",
      "Tie motor-battery GND and ESP32 GND together (common ground) so PWM and direction signals have a shared reference.",
      "Set STBY HIGH via a 3.3V GPIO (or tie to 3.3V during initial bench tests) and check motor stall current against driver continuous/peak ratings on the official datasheet.",
    ],
    ctaHref: "/products/tb6612fng-motor-driver",
    ctaLabel: "View TB6612FNG Driver",
  },
  {
    title: "Connecting a 5V HC-SR04 Ultrasonic Sensor to 3.3V GPIOs",
    tag: "Logic Levels",
    summary:
      "The HC-SR04 Echo pin outputs 5V, which can damage ESP32 or Raspberry Pi Pico W pins. Use a 4-channel bi-directional level shifter or a 1kΩ/2kΩ voltage divider.",
    steps: [
      "Power standard HC-SR04 modules from 5V (3.3V variants like HC-SR04P exist — verify your exact board silkscreen and datasheet).",
      "TRIG accepts 3.3V input on most HC-SR04 boards, though using a level shifter keeps both lines cleanly shifted.",
      "Never wire the 5V ECHO pin directly to a 3.3V GPIO. Place 1 kΩ between ECHO and GPIO, and 2 kΩ between GPIO and GND: Vout = 5 V × 2 / (1 + 2) ≈ 3.33 V.",
      "Confirm the divided voltage with a multimeter before connecting the Echo node to your microcontroller.",
    ],
    ctaHref: "/products/4ch-logic-level-shifter",
    ctaLabel: "View Logic Level Shifter",
  },
  {
    title: "LiPo & 18650 Battery Safety Checklist for Student Teams",
    tag: "Power & Batteries",
    summary:
      "Never discharge LiPo cells below 3.3V/cell, always use a balance charger or TP4056 with protection, and include an accessible power switch + multimeter continuity check.",
    steps: [
      "Inspect cells before every session — discontinue use immediately if puffed, dented, punctured, or smelling sweet/solvent-like.",
      "Check continuity and polarity with a multimeter before plugging in a battery; reverse polarity damages most regulators and drivers instantly.",
      "Use a TP4056 module with integrated DW01 protection for single-cell builds, or a proper balance charger for multi-cell (2S/3S) packs.",
      "Keep a physical power switch (and fuse where high current is involved) accessible, and store/charge packs on a non-flammable surface.",
    ],
    ctaHref: "/compatibility",
    ctaLabel: "Open Compatibility Checker",
  },
];

export default function BlogPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-bold">Engineering Guides</h1>
        <p className="mt-1 text-sm text-muted">
          Practical bench notes to help you wire safely and ship prototypes faster. Always verify
          electrical ratings against official datasheets before powering hardware.
        </p>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {guides.map((g) => (
          <article
            key={g.title}
            className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 space-y-4"
          >
            <div className="space-y-3">
              <Badge variant="primary">{g.tag}</Badge>
              <h2 className="font-heading text-lg font-semibold leading-snug">{g.title}</h2>
              <p className="text-xs text-muted leading-relaxed">{g.summary}</p>
              <details className="rounded-xl border border-border/70 bg-bg p-3 text-xs">
                <summary className="cursor-pointer font-semibold text-text">
                  Read bench checklist
                </summary>
                <ol className="mt-2.5 list-decimal pl-4 space-y-1.5 text-muted leading-relaxed">
                  {g.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </details>
            </div>
            <Link href={g.ctaHref} className="text-xs font-medium text-primary hover:underline">
              {g.ctaLabel} &rarr;
            </Link>
          </article>
        ))}
      </div>
    </div>
  );
}
