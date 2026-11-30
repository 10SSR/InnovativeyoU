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
    ctaHref: "/products/tb6612fng-motor-driver",
    ctaLabel: "View TB6612FNG Driver",
  },
  {
    title: "Connecting a 5V HC-SR04 Ultrasonic Sensor to 3.3V GPIOs",
    tag: "Logic Levels",
    summary:
      "The HC-SR04 Echo pin outputs 5V, which can damage ESP32 or Raspberry Pi Pico W pins. Use a 4-channel bi-directional level shifter or a 1kΩ/2kΩ voltage divider.",
    ctaHref: "/products/4ch-logic-level-shifter",
    ctaLabel: "View Logic Level Shifter",
  },
  {
    title: "LiPo & 18650 Battery Safety Checklist for Student Teams",
    tag: "Power & Batteries",
    summary:
      "Never discharge LiPo cells below 3.3V/cell, always use a balance charger or TP4056 with protection, and include an accessible power switch + multimeter continuity check.",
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
          Practical bench notes to help you wire safely and ship prototypes faster.
        </p>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {guides.map((g) => (
          <article
            key={g.title}
            className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 space-y-4"
          >
            <div className="space-y-2">
              <Badge variant="primary">{g.tag}</Badge>
              <h2 className="font-heading text-lg font-semibold leading-snug">{g.title}</h2>
              <p className="text-xs text-muted leading-relaxed">{g.summary}</p>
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
