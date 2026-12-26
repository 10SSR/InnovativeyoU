import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { Category } from "@/types/domain";

export const adminOnlyCostSchema = z.object({
  referencePriceInr: z.number().nonnegative(),
  exGstSellingPrice: z.number().nonnegative(),
  stretchBuyExGst: z.number().nonnegative(),
  realisticBuyExGst: z.number().nonnegative(),
  maxBuyExGst: z.number().nonnegative(),
  priceBasis: z.string().min(1),
});

export const seedProductSchema = z
  .object({
    sku: z.string().trim().min(1),
    slug: z.string().trim().min(1),
    name: z.string().trim().min(1),
    category: z.string().trim().min(1),
    priceInr: z.number().int().positive(),
    pricePaise: z.number().int().positive(),
    priceVerified: z.boolean().optional().default(false),
    priceSource: z.string().optional().default("unverified_seed"),
    gstRate: z.number().positive(),
    priceIncludesGst: z.literal(true),
    availability: z.enum(["coming_soon", "in_stock", "out_of_stock"]),
    stock: z.number().int().min(0),
    published: z.boolean(),
    complianceReview: z.array(z.enum(["wireless_wpc", "lithium_bis", "authorised_source"])),
    mainsCaution: z.boolean(),
    sellInPacksHint: z.boolean(),
    searchAliases: z.array(z.string().trim().min(1)),
    descriptionDraft: z.boolean(),
    internalNote: z.string(),
    adminOnlyCost: adminOnlyCostSchema,
  })
  .superRefine((item, ctx) => {
    if (item.pricePaise !== item.priceInr * 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Price mismatch for ${item.sku}: pricePaise (${item.pricePaise}) !== priceInr * 100 (${item.priceInr * 100})`,
        path: ["pricePaise"],
      });
    }
  });

export type SeedProduct = z.infer<typeof seedProductSchema>;

/**
 * Maps each seed `category` string to a Firestore `categories/{id}` document ID.
 * Reuses existing categories where they match and defines new ones for the rest.
 */
export const SEED_CATEGORY_MAP: Record<string, string> = {
  "Microcontrollers & Dev Boards": "microcontrollers",
  "Sensors & Modules": "sensors",
  "Motors & Drivers": "motors-drivers",
  Drones: "drone-parts",
  "Power & Batteries": "batteries-power",
  "Communication Modules": "communication",
  "Electronics Basics": "electronics-basics",
  Robotics: "robotics-mechanical",
  "Kits & Sets": "kits-sets",
  "Tools & Accessories": "tools-soldering",
};

export const SEED_CATEGORY_DEFINITIONS: Omit<Category, "parent_id" | "image_url">[] = [
  {
    id: "microcontrollers",
    name: "Microcontrollers & Dev Boards",
    slug: "microcontrollers",
    description: "Microcontroller and development boards for prototyping and embedded builds.",
    sort_order: 1,
  },
  {
    id: "sensors",
    name: "Sensors & Modules",
    slug: "sensors",
    description: "Distance, temperature, moisture, light, motion, and inertial sensor modules.",
    sort_order: 2,
  },
  {
    id: "motors-drivers",
    name: "Motors & Drivers",
    slug: "motors-drivers",
    description: "Servos, geared motors, stepper motors, and motor driver modules.",
    sort_order: 3,
  },
  {
    id: "drone-parts",
    name: "Drones",
    slug: "drone-parts",
    description: "Brushless motors, ESCs, and propellers for multirotor builds.",
    sort_order: 4,
  },
  {
    id: "batteries-power",
    name: "Power & Batteries",
    slug: "batteries-power",
    description: "Battery cells, holders, chargers, and DC-DC voltage regulators.",
    sort_order: 5,
  },
  {
    id: "communication",
    name: "Communication Modules",
    slug: "communication",
    description: "Bluetooth and 2.4 GHz wireless communication modules.",
    sort_order: 6,
  },
  {
    id: "electronics-basics",
    name: "Electronics Basics",
    slug: "electronics-basics",
    description: "Relays, OLED/LCD displays, breadboards, and jumper wires.",
    sort_order: 7,
  },
  {
    id: "robotics-mechanical",
    name: "Robotics",
    slug: "robotics-mechanical",
    description: "Robot car chassis kits and mechanical build parts.",
    sort_order: 8,
  },
  {
    id: "kits-sets",
    name: "Kits & Sets",
    slug: "kits-sets",
    description: "Multi-component sensor kits and beginner electronics starter sets.",
    sort_order: 9,
  },
  {
    id: "tools-soldering",
    name: "Tools & Accessories",
    slug: "tools-soldering",
    description: "Soldering kits, multimeters, glue guns, and bench tools.",
    sort_order: 10,
  },
];

export function validateSeedProducts(raw: unknown): SeedProduct[] {
  const arr = z.array(seedProductSchema).min(1).parse(raw);

  const seenSkus = new Set<string>();
  const seenSlugs = new Set<string>();

  for (const item of arr) {
    if (seenSkus.has(item.sku)) {
      throw new Error(`Duplicate SKU in seed: ${item.sku}`);
    }
    seenSkus.add(item.sku);

    if (seenSlugs.has(item.slug)) {
      throw new Error(`Duplicate slug in seed: ${item.slug}`);
    }
    seenSlugs.add(item.slug);

    if (!SEED_CATEGORY_MAP[item.category]) {
      throw new Error(`Unmapped category "${item.category}" for SKU ${item.sku}`);
    }
  }

  return arr;
}

export function loadAndValidateSeed(
  filePath = path.resolve(process.cwd(), "data", "products.seed.json")
): SeedProduct[] {
  const rawText = fs.readFileSync(filePath, "utf8");
  const parsedJson: unknown = JSON.parse(rawText);
  return validateSeedProducts(parsedJson);
}

/**
 * Generates a short, neutral, original description from the seed fields only,
 * without inventing technical specs or claiming quality/speed/brand origin.
 */
export function buildNeutralDraftDescription(item: SeedProduct): {
  shortDescription: string;
  description: string;
} {
  const shortDescription = `${item.name} in ${item.category}.`;
  const lines = [
    `${item.name} for electronics prototyping, learning, and DIY builds (${item.category}).`,
    item.mainsCaution
      ? "Safety note: Observe electrical isolation and voltage limits before connecting loads."
      : null,
  ].filter(Boolean);
  return {
    shortDescription,
    description: lines.join(" "),
  };
}
