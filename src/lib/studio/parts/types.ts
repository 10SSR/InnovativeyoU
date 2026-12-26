export type PartCategory =
  | "controller"
  | "sensor"
  | "actuator"
  | "driver"
  | "power"
  | "structure"
  | "fastener"
  | "wiring"
  | "prototype"
  | "primitive";

export interface SilhouetteShape {
  kind: "rect" | "circle" | "line" | "polyline";
  /** Coordinates normalized to [-0.5, 0.5] of the projected view width/height */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  cx?: number;
  cy?: number;
  r?: number;
  rx?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  points?: [number, number][];
  style?: "solid" | "hidden" | "center";
}

export interface PartSilhouetteSet {
  front: SilhouetteShape[];
  top: SilhouetteShape[];
  side: SilhouetteShape[];
  isRound?: boolean;
}

export interface StudioPartDefinition {
  key: string;
  name: string;
  category: PartCategory;
  /** Default dimensions [widthX, heightY, depthZ] in millimetres */
  defaultSizeMm: [number, number, number];
  /** Catalogue SKU key for server-side lookup (null if not sold in catalogue) */
  skuKey: string | null;
  /** Optional slug fallback for server-side lookup */
  slugHint: string | null;
  /** True for generic shapes (chassis plate, standoff, box, cylinder, etc.) */
  isGeneric: boolean;
  /** Relative label anchor offset normalized to half-extents [x, y, z] */
  labelAnchor: [number, number, number];
  /** Optional animation hook supported by this part */
  animationHint?: "rotate_x" | "rotate_y" | "rotate_z" | "oscillate_y";
  /** Deterministic 2D silhouettes for Front, Top, Right Side views */
  silhouettes: PartSilhouetteSet;
}

export interface CatalogueMatch {
  sku: string;
  productId: string;
  slug: string;
  name: string;
  pricePaise: number;
  mrpPaise: number;
  gstRate: number;
  stockQty: number;
  imageUrl: string | null;
}

export interface EnrichedStudioPart extends StudioPartDefinition {
  catalogue: CatalogueMatch | null;
}
