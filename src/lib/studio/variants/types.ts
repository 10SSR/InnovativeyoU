import type { DesignBrief, KnownFamilyId } from "../brief";
import type { DesignSpec } from "../spec-schema";

export type ExtraKind =
  | "fin"
  | "scoop"
  | "vent"
  | "spoiler"
  | "canopy"
  | "skirt"
  | "light_bar"
  | "antenna"
  | "guard"
  | "bumper";

export interface VariantDescriptor {
  id: string;
  family: KnownFamilyId;
  label: string;
  description: string;
  match: (brief: DesignBrief) => boolean;
  build: (brief: DesignBrief) => {
    spec: DesignSpec;
    extrasApplied: ExtraKind[];
  };
}
