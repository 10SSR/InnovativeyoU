import "server-only";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { getAdminDb } from "@/lib/firebase/admin";
import { evaluateCompatibility } from "@/lib/compat/engine";
import { checkIpAndNaming } from "@/lib/kits/ip-guard";
import { evaluateKitCompliance } from "@/lib/kits/compliance";
import type { KitPerformanceTier, KitSizeClass, Product } from "@/types/domain";
import { slugify } from "@/lib/utils/format";

export const generateKitInputSchema = z.object({
  projectIdea: z.string().min(3).max(300),
  ageRange: z.string().max(20).default("14+"),
  intendedAgeMin: z.number().int().min(14).max(99).default(14),
  experienceLevel: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
  sizeClass: z.enum(["micro", "small", "medium", "large", "any"]).default("small"),
  budgetInr: z.number().min(200).max(100000).optional(),
  performanceTier: z.enum(["basic", "standard", "pro"]).default("standard"),
  solderingAllowed: z.boolean().default(false),
  generateAllTiers: z.boolean().default(false),
});

export type GenerateKitInput = z.infer<typeof generateKitInputSchema>;

const aiKitResponseSchema = z.object({
  name: z.string(),
  description: z.string(),
  learningOutcomes: z.array(z.string()).max(6),
  safetyNotes: z.string(),
  estimatedBuildTime: z.string(),
  guideContent: z.string(),
  items: z.array(
    z.object({
      productId: z.string(),
      quantity: z.number().int().min(1).max(10),
      role: z.string(),
      isOptional: z.boolean().default(false),
      notes: z.string().optional(),
    })
  ),
  missingParts: z.array(z.string()).default([]),
});

export interface GeneratedDraftKit {
  id: string;
  name: string;
  slug: string;
  description: string;
  projectType: string;
  ageRange: string;
  difficulty: string;
  level: "beginner" | "intermediate" | "advanced";
  sizeClass: KitSizeClass;
  performanceTier: KitPerformanceTier;
  solderingRequired: boolean;
  learningOutcomes: string[];
  safetyNotes: string;
  estimatedBuildTime: string;
  guideContent: string;
  discount_percent: number;
  status: "draft";
  is_active: false;
  createdBy: "ai";
  items: {
    id: string;
    product_id: string;
    quantity: number;
    role: string;
    is_optional: boolean;
    is_swappable: boolean;
    swap_group: string | null;
    notes: string | null;
  }[];
  missing_parts: string[];
  computed_separate_paise: number;
  computed_price_paise: number;
  computed_weight_g: number;
  compat_verdict: string;
  compat_summary: string;
  createdAt: string;
  updatedAt: string;
}

export async function generateDraftKitWithAI(
  input: GenerateKitInput,
  tierOverride?: KitPerformanceTier
): Promise<GeneratedDraftKit> {
  const tier = tierOverride ?? input.performanceTier;
  const db = getAdminDb();
  const prodSnap = await db.collection("products").where("is_active", "==", true).get();
  const allProducts = prodSnap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
  const prodById = new Map(allProducts.map((p) => [p.id, p]));

  const catalogueSummary = allProducts.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category_id,
    price_inr: Math.round(p.price_paise / 100),
    stock: p.stock_qty,
    role: p.product_electrical?.component_role ?? null,
    logic_v: p.product_electrical?.logic_level_v ?? null,
    v_min: p.product_electrical?.operating_voltage_min ?? null,
    v_max: p.product_electrical?.operating_voltage_max ?? null,
  }));

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  let parsedAi: z.infer<typeof aiKitResponseSchema> | null = null;

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const res = await ai.models.generateContent({
        model,
        contents: `You are a hardware kit architect for InnovativeyoU.
Assemble a "${tier}" tier kit for: "${input.projectIdea}".
Constraints:
- Experience level: ${input.experienceLevel}, Age: ${input.ageRange}, Size: ${input.sizeClass}
- Soldering allowed: ${input.solderingAllowed ? "Yes" : "No (prefer solderless breadboard/jumper parts)"}
- Target budget: ${input.budgetInr ? `₹${input.budgetInr}` : "Flexible"}

CRITICAL RULES:
1. ONLY use productId values from the REAL CATALOGUE below. NEVER invent product IDs or fake parts.
2. If a needed component does not exist in the catalogue, list its name in "missingParts" instead of inventing a product.
3. Include supporting parts (wires, breadboard, motor driver, level shifter for 3.3V+5V, power) if available.

REAL CATALOGUE:
${JSON.stringify(catalogueSummary)}

Return ONLY valid JSON matching:
{
  "name": string,
  "description": string,
  "learningOutcomes": string[],
  "safetyNotes": string,
  "estimatedBuildTime": string,
  "guideContent": string,
  "items": [{ "productId": string, "quantity": number, "role": string, "isOptional": boolean, "notes": string }],
  "missingParts": string[]
}`,
        config: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      });
      if (res.text) {
        const candidate = aiKitResponseSchema.safeParse(JSON.parse(res.text));
        if (candidate.success) parsedAi = candidate.data;
      }
    } catch (err) {
      console.error("AI kit generation error:", err instanceof Error ? err.message : err);
    }
  }

  // Deterministic filtering: keep ONLY real catalogue product IDs
  const realItems: GeneratedDraftKit["items"] = [];
  const missingParts = new Set<string>(parsedAi?.missingParts ?? []);

  for (const it of parsedAi?.items ?? []) {
    const prod = prodById.get(it.productId);
    if (!prod) {
      missingParts.add(it.productId);
      continue;
    }
    realItems.push({
      id: `${prod.id}-${it.role}`,
      product_id: prod.id,
      quantity: it.quantity,
      role: it.role,
      is_optional: it.isOptional,
      is_swappable: it.role === "brain" || it.role === "driver",
      swap_group: it.role === "brain" ? "mcu" : it.role === "driver" ? "driver" : null,
      notes: it.notes ?? null,
    });
  }

  // Deterministic compatibility validation (Gemini NEVER decides safety!)
  const compatReport = evaluateCompatibility(
    realItems.map((ri) => {
      const p = prodById.get(ri.product_id)!;
      return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        quantity: ri.quantity,
        electrical: p.product_electrical ?? null,
      };
    })
  );

  let separatePaise = 0;
  let weightG = 0;
  for (const ri of realItems) {
    const p = prodById.get(ri.product_id);
    if (!p) continue;
    separatePaise += p.price_paise * ri.quantity;
    weightG += (p.attributes?.weight_g ?? 0) * ri.quantity;
  }

  const discountPercent = tier === "pro" ? 15 : tier === "standard" ? 12 : 10;
  const kitPricePaise = Math.round(separatePaise * (1 - discountPercent / 100));
  const nowIso = new Date().toISOString();
  const baseName = parsedAi?.name || `InnovativeyoU ${input.projectIdea} (${tier})`;
  const slug = `${slugify(baseName)}-${Date.now().toString(36).slice(-4)}`;
  const description =
    parsedAi?.description ||
    `AI-assembled draft kit for ${input.projectIdea} (${tier} tier). Admin review required before publishing.`;
  const projectType = input.projectIdea.toLowerCase().includes("drone")
    ? "drone"
    : input.projectIdea.toLowerCase().includes("solar")
      ? "solar"
      : input.projectIdea.toLowerCase().includes("iot")
        ? "iot"
        : "robot";

  const ipCheck = checkIpAndNaming({ name: baseName, slug, description });
  if (!ipCheck.passed) {
    throw new Error(`IP/Naming guard rejected AI kit output: ${ipCheck.violations.join("; ")}`);
  }

  const resolvedProducts = realItems
    .map((ri) => prodById.get(ri.product_id))
    .filter((p): p is Product => Boolean(p));
  const compliance = evaluateKitCompliance(
    {
      name: baseName,
      description,
      projectType,
      intendedAgeMin: input.intendedAgeMin ?? 14,
      safetyNotes: parsedAi?.safetyNotes,
    },
    resolvedProducts
  );

  return {
    id: slug,
    name: baseName,
    slug,
    description,
    projectType,
    ageRange: input.ageRange || "14+",
    intendedAgeMin: input.intendedAgeMin ?? 14,
    difficulty:
      input.experienceLevel === "beginner"
        ? "1/5"
        : input.experienceLevel === "intermediate"
          ? "3/5"
          : "4/5",
    level: input.experienceLevel,
    sizeClass: input.sizeClass,
    performanceTier: tier,
    solderingRequired: input.solderingAllowed,
    learningOutcomes: parsedAi?.learningOutcomes ?? [],
    safetyNotes:
      parsedAi?.safetyNotes ||
      "Verify all power and logic voltage ratings before powering on.",
    estimatedBuildTime: parsedAi?.estimatedBuildTime || "2-3 hours",
    guideContent: parsedAi?.guideContent || "Review wiring and compatibility report before assembly.",
    discount_percent: discountPercent,
    status: "draft", // NEVER auto-publish!
    is_active: false,
    createdBy: "ai",
    items: realItems,
    missing_parts: Array.from(missingParts),
    computed_separate_paise: separatePaise,
    computed_price_paise: kitPricePaise,
    computed_weight_g: weightG,
    compat_verdict: compatReport.overallVerdict,
    compat_summary: compatReport.summary,
    ipCheck,
    complianceStatus: compliance.complianceStatus,
    complianceFlags: compliance.flags,
    createdAt: nowIso,
    updatedAt: nowIso,
  } as GeneratedDraftKit;
}
