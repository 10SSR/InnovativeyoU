"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";

export type TemplateCategory = "all" | "robots" | "drones" | "vehicles" | "bionics";

export interface StudioTemplateItem {
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<TemplateCategory, "all">;
  prompt: string;
  image: string;
  badge: string;
}

const TEMPLATES: StudioTemplateItem[] = [
  {
    id: "quadcopter",
    title: "Quadcopter Drone",
    subtitle: "X-frame, 4 brushless motors, 4-in-1 ESC, FC & LiPo",
    category: "drones",
    prompt: "quadcopter drone",
    image: "/images/studio-templates/drone.png",
    badge: "4 Motors",
  },
  {
    id: "rc-car",
    title: "RC Robot Car",
    subtitle: "4-wheel rover with ESP32, L298N, 18650 cradle & canopy",
    category: "vehicles",
    prompt: "RC car",
    image: "/images/studio-templates/car.png",
    badge: "4WD",
  },
  {
    id: "robot-arm",
    title: "Desktop Robot Arm",
    subtitle: "4-DOF articulated arm with SG90 servos & gripper",
    category: "robots",
    prompt: "robot arm",
    image: "/images/studio-templates/arm.png",
    badge: "4-DOF",
  },
  {
    id: "tank-mbt",
    title: "Tracked Battle Tank",
    subtitle: "Treaded hull, rotating turret, barrel & road wheels",
    category: "vehicles",
    prompt: "modern battle tank",
    image: "/images/studio-templates/tank.png",
    badge: "Tracked",
  },
  {
    id: "batmobile",
    title: "Dark Hero GT Car",
    subtitle: "Low-slung twin-fin RC coupe with clear electronics bay",
    category: "vehicles",
    prompt: "Batmobile styled RC car",
    image: "/images/studio-templates/batmobile.png",
    badge: "Custom GT",
  },
  {
    id: "bionic-hand",
    title: "Bionic Hand",
    subtitle: "5 articulated fingers, wrist cuff & tendon servos",
    category: "bionics",
    prompt: "bionic hand",
    image: "/images/studio-templates/hand.png",
    badge: "5 Fingers",
  },
  {
    id: "hexapod",
    title: "Hexapod Walker",
    subtitle: "6-legged multi-servo crawling robot chassis",
    category: "robots",
    prompt: "hexapod robot",
    image: "/images/studio-templates/hexapod.png",
    badge: "18 Servos",
  },
  {
    id: "aircraft",
    title: "Fixed-Wing Aircraft",
    subtitle: "Nose-prop fuselage, main wing, tailplane & landing gear",
    category: "drones",
    prompt: "aeroplane",
    image: "/images/studio-templates/aircraft.png",
    badge: "Aero",
  },
];

const CATEGORIES: Array<{ id: TemplateCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "robots", label: "Robots" },
  { id: "drones", label: "Drones" },
  { id: "vehicles", label: "Vehicles" },
  { id: "bionics", label: "Bionics" },
];

interface StudioTemplateGalleryProps {
  disabled?: boolean;
  onSelectTemplate: (prompt: string) => void;
}

/**
 * Filterable visual gallery of real rendered Phase 2 Concept Studio 3D templates.
 */
export function StudioTemplateGallery({
  disabled = false,
  onSelectTemplate,
}: StudioTemplateGalleryProps) {
  const [category, setCategory] = useState<TemplateCategory>("all");

  const counts = useMemo(() => {
    const map: Record<TemplateCategory, number> = {
      all: TEMPLATES.length,
      robots: 0,
      drones: 0,
      vehicles: 0,
      bionics: 0,
    };
    for (const t of TEMPLATES) map[t.category] += 1;
    return map;
  }, []);

  const filtered = useMemo(
    () => (category === "all" ? TEMPLATES : TEMPLATES.filter((t) => t.category === category)),
    [category]
  );

  return (
    <div className="space-y-3" data-testid="studio-template-gallery">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          Start from a 3D template
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              data-testid={`studio-gallery-filter-${cat.id}`}
              onClick={() => setCategory(cat.id)}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                category === cat.id
                  ? "border-primary bg-primary text-primary-fg"
                  : "border-border bg-surface text-muted hover:text-foreground"
              }`}
            >
              {cat.label}
              <span className="font-mono text-[10px] opacity-75">{counts[cat.id]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {filtered.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            disabled={disabled}
            data-testid={`studio-gallery-card-${tpl.id}`}
            onClick={() => onSelectTemplate(tpl.prompt)}
            className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface text-left transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-lg disabled:opacity-50"
          >
            <div className="relative h-36 w-full overflow-hidden bg-[#eef2f6]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={tpl.image}
                alt={tpl.title}
                loading="lazy"
                className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
              />
              <span className="absolute right-2 top-2 rounded-full border border-slate-300/80 bg-white/85 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-800 backdrop-blur">
                {tpl.badge}
              </span>
            </div>
            <div className="flex flex-1 flex-col gap-1 p-3.5">
              <div className="text-sm font-semibold text-foreground">{tpl.title}</div>
              <p className="line-clamp-2 text-[11px] text-muted">{tpl.subtitle}</p>
              <span className="mt-auto inline-flex items-center gap-1 pt-2 text-[11px] font-medium text-primary">
                Build this <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
