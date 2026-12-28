import type { DesignBrief } from "../brief";
import { generateArchetypeSpec } from "../archetypes";
import type { DesignSpec } from "../spec-schema";
import { CAR_VARIANTS } from "./car-variants";
import { DRONE_VARIANTS } from "./drone-variants";
import { MECHANICAL_VARIANTS } from "./mechanical-variants";
import { TANK_VARIANTS } from "./tank-variants";
import type { VariantDescriptor } from "./types";

export const ALL_VARIANTS: VariantDescriptor[] = [
  ...CAR_VARIANTS,
  ...DRONE_VARIANTS,
  ...TANK_VARIANTS,
  ...MECHANICAL_VARIANTS,
];

export function listVariantDescriptorsForPrompt(): string {
  return ALL_VARIANTS.map((v) => `- [${v.family}/${v.id}] ${v.label}: ${v.description}`).join("\n");
}

/**
 * Resolves a DesignBrief to the best matching family variant and generates a
 * unique, complete DesignSpec (strict catalogue electronics + freeform body shapes[]).
 * Returns null only when brief.family === "freeform".
 */
export function buildSpecFromVariant(brief: DesignBrief): {
  spec: DesignSpec;
  variantId: string;
} | null {
  if (brief.family === "freeform") return null;

  // Check dedicated rich v2 variants first
  const candidates = ALL_VARIANTS.filter((v) => v.family === brief.family);
  if (candidates.length > 0) {
    const chosen = candidates.find((v) => v.match(brief)) ?? candidates[candidates.length - 1]!;
    const out = chosen.build(brief);
    return {
      spec: out.spec,
      variantId: chosen.id,
    };
  }

  // Delegate existing everyday IoT/robotics archetypes (hexapod, plant_watering, weather_station, etc.)
  const archMap: Record<string, Parameters<typeof generateArchetypeSpec>[0]> = {
    hexapod: "hexapod_basic",
    plant_watering: "plant_watering",
    weather_station: "weather_station",
    smart_dustbin: "smart_dustbin",
    smart_lamp: "smart_lamp",
    solar_tracker: "solar_tracker",
  };
  const archId = archMap[brief.family];
  if (!archId) return null;

  const generated = generateArchetypeSpec(archId, {}, {
    title: brief.object_name.slice(0, 64),
    subtitle: brief.object_name,
  });
  return {
    variantId: archId,
    spec: {
      ...generated.spec,
      family: brief.family,
      variant: archId,
      styleKeywords: brief.style_keywords,
    },
  };
}
