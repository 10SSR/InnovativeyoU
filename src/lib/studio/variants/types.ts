import type { DesignBrief, KnownFamilyId } from "../brief";
import type { DesignSpec } from "../spec-schema";

export type ExtraKind =
  // Car & shared aero/utility extras
  | "fin"
  | "scoop"
  | "vent"
  | "spoiler"
  | "canopy"
  | "skirt"
  | "light_bar"
  | "antenna"
  | "guard"
  | "bumper"
  // Tank-specific extras
  | "smoke_launchers"
  | "reactive_armor"
  | "tank_side_skirts"
  | "commander_cupola"
  | "spare_tracks"
  | "tow_hooks"
  | "searchlight"
  // Drone extras
  | "landing_skids"
  | "camera_mount"
  | "prop_guards"
  // Aircraft extras
  | "underwing_pods"
  | "pitot_probe"
  // Boat extras
  | "deck_rails"
  | "buoyancy_fenders"
  // Arm / Hand / Hexapod / Neutral extras
  | "cable_clips"
  | "wrist_pad"
  | "grip_pads"
  | "sensor_mast"
  | "structural_brace";

export interface ExtraDescriptor {
  kind: ExtraKind;
  label: string;
  allowedFamilies: readonly KnownFamilyId[] | "all";
  allowedVariants?: readonly string[];
  /** Valid structural parent groups this extra may mount onto (never another extra unless explicit). */
  mountsOn: readonly string[];
  /** Max instances of this extra allowed per design spec. */
  maxCount: number;
  symmetric?: boolean;
  /** Keywords matched against user's optional "What should be improved?" focus prompt. */
  keywords: readonly string[];
  defaultReason: string;
}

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
