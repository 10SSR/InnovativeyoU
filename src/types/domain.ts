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
  gst_rate: number;
  stock_qty: number;
  is_active: boolean;
  tags: string[];
  applications: string[];
  created_at?: string;
  categories?: Category | null;
  product_images?: ProductImage[];
  product_specs?: ProductSpec[];
  product_documents?: ProductDocument[];
  product_electrical?: ProductElectrical | null;
}

export interface Kit {
  id: string;
  name: string;
  slug: string;
  description: string;
  difficulty: string;
  level: "beginner" | "intermediate" | "advanced";
  discount_percent: number;
  image_url: string | null;
  is_active: boolean;
}

export interface KitItem {
  id: string;
  kit_id: string;
  product_id: string;
  quantity: number;
  is_optional: boolean;
  is_swappable: boolean;
  swap_group: string | null;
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
