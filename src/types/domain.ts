export type VerificationStatus = "verified" | "unverified";

export type ComponentRole =
  | "mcu"
  | "sensor"
  | "motor"
  | "motor_driver"
  | "power_supply"
  | "battery"
  | "comm"
  | "actuator"
  | "passive"
  | "other";

export interface Category {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  sort_order: number;
}

export interface ProductImage {
  id: string;
  product_id: string;
  url: string;
  alt: string;
  sort_order: number;
}

export interface ProductSpec {
  id: string;
  product_id: string;
  key: string;
  value: string;
  unit: string | null;
  verification_status: VerificationStatus;
  source_url: string | null;
}

export interface ProductDocument {
  id: string;
  product_id: string;
  type: "datasheet" | "manual" | "guide";
  title: string;
  storage_path: string;
}

export interface ProductElectrical {
  product_id: string;
  component_role: ComponentRole;
  operating_voltage_min: number | null;
  operating_voltage_max: number | null;
  logic_level_v: number | null;
  max_current_ma: number | null;
  typical_current_ma: number | null;
  stall_current_ma: number | null;
  supply_max_current_ma: number | null;
  interfaces: string[];
  pins_required: number;
  gpio_count: number | null;
  i2c_addresses: string[];
  requires_flyback_diode: boolean;
  notes: string | null;
  verification_status: VerificationStatus;
  source_url: string | null;
}

export interface ProductDimensionsMm {
  length?: number | null;
  width?: number | null;
  height?: number | null;
}

export interface BulkPriceTier {
  minQty: number;
  discountPercent: number;
}

export interface ProductAttributes {
  size_class?: "micro" | "small" | "medium" | "large" | "tiny" | "mini" | "any" | null;
  weight_g?: number | null;
  dimensions_mm?: ProductDimensionsMm | null;
  mounting_hole_mm?: number | null;
  propeller_diameter_inch?: number | null;
  motor_stator_size?: string | null;
  frame_wheelbase_mm?: number | null;
  motor_type?: "brushed" | "brushless" | "servo" | "stepper" | null;
  kv_rating?: number | null;
  rpm?: number | null;
  torque_kg_cm?: number | null;
  efficiency_percent?: number | null;
  thrust_g?: number | null;
  thrust_per_watt?: number | null;
  battery_chemistry?: "li-ion" | "lipo" | "nimh" | "lead-acid" | null;
  capacity_mah?: number | null;
  energy_density_wh_kg?: number | null;
  c_rating?: number | null;
  cells?: number | null;
  rechargeable?: boolean | null;
  connector_type?: string | null;
  beginner_friendly?: boolean;
  project_types?: string[];
  experience_level?: "beginner" | "intermediate" | "advanced" | null;
  soldering_required?: boolean | null;
  breadboard_friendly?: boolean | null;
  header_pins_soldered?: boolean | null;
  has_datasheet?: boolean;
  has_code_example?: boolean;
  has_tutorial?: boolean;
  library_support?: string[];
  is_original?: boolean | null;
  power_source?: string[];
  low_power?: boolean;
  sleep_current_ua?: number | null;
  wireless_range_m?: number | null;
  board_family?: string | null;
  chip?: string | null;
  flash_kb?: number | null;
  ram_kb?: number | null;
  usb_type?: string | null;
  measures?: string[];
  ip_rating?: string | null;
  operating_temp_range?: string | null;
  course_tags?: string[];
  free_shipping?: boolean;
  fast_delivery?: boolean;
  bulk_tiers?: BulkPriceTier[];
  tradeoff_note?: string | null;
  verification_status?: VerificationStatus;
  source?: string | null;
}

export type ProductAvailability = "in_stock" | "out_of_stock" | "coming_soon";

export type ComplianceReviewReason =
  | "wireless_wpc"
  | "lithium_bis"
  | "authorised_source";

export interface ProductAdminOnlyCost {
  referencePriceInr: number;
  exGstSellingPrice: number;
  stretchBuyExGst: number;
  realisticBuyExGst: number;
  maxBuyExGst: number;
  priceBasis: string;
}

export interface PriceHistoryEntry {
  id: string;
  old_price_paise: number;
  new_price_paise: number;
  old_price_inr: number;
  new_price_inr: number;
  changed_by: string;
  changed_at: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  slug: string;
  brand: string;
  short_description: string;
  description: string;
  category_id: string | null;
  price_paise: number;
  mrp_paise: number;
  priceVerified?: boolean;
  priceSource?: string | null;
  gst_rate: number;
  price_includes_gst?: boolean;
  stock_qty: number;
  is_active: boolean;
  published?: boolean;
  availability?: ProductAvailability;
  is_placeholder?: boolean;
  supplier_note?: string | null;
  compliance_review?: string[];
  compliance_cleared_by?: string | null;
  compliance_cleared_at?: string | null;
  mains_caution?: boolean;
  sell_in_packs_hint?: boolean;
  search_aliases?: string[];
  description_draft?: boolean;
  description_final?: string | null;
  internal_note?: string | null;
  bis_crs_number?: string | null;
  bis_verified?: boolean;
  origin_country?: string | null;
  wpc_eta_number?: string | null;
  wireless_bands?: string[];
  tags: string[];
  applications: string[];
  rating_avg?: number;
  rating_count?: number;
  popularity_score?: number;
  attributes?: ProductAttributes | null;
  created_at?: string;
  updated_at?: string;
  categories?: Category | null;
  product_images?: ProductImage[];
  product_specs?: ProductSpec[];
  product_documents?: ProductDocument[];
  product_electrical?: ProductElectrical | null;
}

export type KitSizeClass = "micro" | "small" | "medium" | "large" | "any";
export type KitPerformanceTier = "basic" | "standard" | "pro";
export type KitStatus = "draft" | "published" | "archived";
export type KitAvailability = "in_stock" | "partial" | "coming_soon";
export type KitBuildType = "diy" | "no-soldering" | "plug-and-play-parts";
export type KitCompatibilityStatus = "verified" | "possible" | "needs_checking" | "incompatible";
export type ComplianceStatus = "pending_review" | "needs_review" | "cleared" | "rejected";

export type KitBadgeKey =
  | "lightest"
  | "smallest"
  | "fastest"
  | "longest_runtime"
  | "most_efficient"
  | "most_powerful"
  | "best_value"
  | "easiest_first_build"
  | "most_durable"
  | "best_for_camera";

export interface KitBadge {
  key: KitBadgeKey;
  label: string;
  valueLabel?: string;
  verified: boolean;
}

export interface VerifiedMetric {
  value: number | string;
  unit?: string;
  source?: string;
}

export interface SolarCompliance {
  panelRatedW?: number | null;
  panelRatedV?: number | null;
  bisRegistrationNumber?: string | null;
  scopeConfirmedBy?: string | null;
  scopeNotes?: string | null;
  status: "needs_review" | "cleared" | "rejected";
}

export interface WirelessCompliance {
  hasRadio: boolean;
  bands: string[];
  etaNumber?: string | null;
  supplierDeclaration?: string | null;
  reviewedBy?: string | null;
  status: "not_applicable" | "needs_review" | "cleared" | "rejected";
}

export interface KitComplianceFlags {
  isToyRisk?: boolean;
  lithiumUnverified?: boolean;
  droneImportRestricted?: boolean;
  solarNeedsReview?: boolean;
  wirelessNeedsReview?: boolean;
  mains230VRisk?: boolean;
  regulatedFinishedProduct?: boolean;
  healthClaimRisk?: boolean;
}

export interface Kit {
  id: string;
  name: string;
  slug: string;
  description: string;
  difficulty: string;
  level: "beginner" | "intermediate" | "advanced";
  discount_percent: number;
  bundleDiscountPercent?: number;
  image_url: string | null;
  is_active: boolean;
  projectType?: string;
  family?: string | null;
  ageRange?: string;
  intendedAgeMin?: number;
  sizeClass?: KitSizeClass;
  performanceTier?: KitPerformanceTier;
  tier?: KitPerformanceTier;
  buildType?: KitBuildType;
  purposeTags?: string[];
  suitabilityTags?: string[];
  branchTags?: string[];
  platform?: string | null;
  powerSource?: string | null;
  connectivity?: string[];
  solderingRequired?: boolean;
  tutorialUrl?: string | null;
  guideContent?: string | null;
  learningOutcomes?: string[];
  estimatedBuildTime?: string | null;
  images?: string[];
  tags?: string[];
  status?: KitStatus;
  createdBy?: "admin" | "ai";
  safetyNotes?: string | null;
  safetyNotesList?: string[];
  legalNotes?: string[];
  includedChecklist?: string[];
  notIncludedChecklist?: string[];
  familySlug?: string | null;
  totalWeightG?: number | null;
  weightVerified?: boolean;
  verifiedMetrics?: Record<string, VerifiedMetric>;
  designGoals?: string[];
  badges?: KitBadge[];
  availability?: KitAvailability;
  compatibilityStatus?: KitCompatibilityStatus;
  compatibilityNotes?: string[];
  complianceStatus?: ComplianceStatus;
  complianceFlags?: KitComplianceFlags;
  ipCheck?: { passed: boolean; violations: string[] };
  importForm?: "components" | "assembled/CKD/SKD";
  solarCompliance?: SolarCompliance;
  wirelessCompliance?: WirelessCompliance;
  isToyRisk?: boolean;
  toyRiskCleared?: boolean;
  toyBisLicence?: string | null;
  toyDecisionNote?: string | null;
  hasMains230V?: boolean;
  hasHealthClaimRisk?: boolean;
  isRegulatedFinishedProduct?: boolean;
  projectReportStarter?: string | null;
  vivaQuestions?: { q: string; a: string }[];
  buildableModels?: string[];
  // RC Car specific attributes
  scaleClass?: string | null;
  driveType?: "2WD" | "4WD" | null;
  terrain?: string | null;
  completionLevel?: string | null;
  createdAt?: string;
  updatedAt?: string;
  kit_items?: KitItem[];
  computed_price_paise?: number;
  computed_separate_paise?: number;
  computed_weight_g?: number;
  in_stock?: boolean;
  missing_items?: string[];
}

export interface KitItem {
  id: string;
  kit_id: string;
  product_id: string;
  quantity: number;
  role?: string;
  is_optional: boolean;
  is_swappable: boolean;
  swap_group: string | null;
  allowed_alternatives?: string[];
  notes?: string | null;
  products?: Product;
}

export interface UserPreferences {
  theme?: "dark" | "light";
  experienceLevel?: "beginner" | "intermediate" | "pro";
  preferredPlatform?: "arduino" | "esp32" | "pico" | "any";
  preferredVoltage?: "3.3V" | "5V" | "any";
}

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
  role: "customer" | "admin";
  tier: "free" | "premium";
  preferences?: UserPreferences;
  created_at: string;
}

export interface Address {
  id: string;
  user_id: string;
  name: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  is_default: boolean;
}

export interface Project {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  category: string | null;
  status: "idea" | "planning" | "building" | "testing" | "done";
  budget_paise: number | null;
  checklist: { id: string; label: string; done: boolean }[];
  created_at: string;
  updated_at: string;
}
