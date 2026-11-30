import "server-only";
import { Type, type FunctionDeclaration } from "@google/genai";
import { getAdminDb } from "@/lib/firebase/admin";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { runSmartSearch } from "@/lib/search/query";
import { evaluateCompatibility } from "@/lib/compat/engine";
import type { Product } from "@/types/domain";

export const AI_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "search_products",
    description:
      "Search real products in the InnovativeyoU catalogue by keyword, category, or in-stock status.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Search keywords (e.g. 'esp32', 'ultrasonic', 'motor driver')",
        },
        inStockOnly: { type: Type.BOOLEAN, description: "Filter to in-stock items only" },
        limit: { type: Type.NUMBER, description: "Max items to return (default 6)" },
      },
      required: ["query"],
    },
  },
  {
    name: "get_product_details",
    description: "Get full product details, price, stock, and specs by product slug.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        slug: { type: Type.STRING, description: "Product slug (e.g. 'esp32-devkit-v1')" },
      },
      required: ["slug"],
    },
  },
  {
    name: "get_product_electrical_specs",
    description:
      "Get electrical voltage, logic level, current, and interface specs for a product slug.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        slug: { type: Type.STRING, description: "Product slug" },
      },
      required: ["slug"],
    },
  },
  {
    name: "check_compatibility",
    description:
      "Run the deterministic compatibility rule engine on a list of product slugs to verify voltage, logic levels, current budget, and motor drivers.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        slugs: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "List of product slugs to check together",
        },
      },
      required: ["slugs"],
    },
  },
  {
    name: "get_kit",
    description: "Get details and included components of a project kit by slug.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        slug: { type: Type.STRING, description: "Kit slug (e.g. 'obstacle-avoiding-robot-kit')" },
      },
      required: ["slug"],
    },
  },
  {
    name: "add_to_project",
    description: "Add a product (by slug) to one of the signed-in user's workspace projects.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        projectId: { type: Type.STRING, description: "Workspace project ID" },
        productSlug: { type: Type.STRING, description: "Product slug to add" },
        quantity: { type: Type.NUMBER, description: "Quantity (default 1)" },
      },
      required: ["projectId", "productSlug"],
    },
  },
];

export async function executeAiTool(
  name: string,
  args: Record<string, unknown>,
  collectedProducts: Map<string, Product>
): Promise<unknown> {
  const db = getAdminDb();

  switch (name) {
    case "search_products": {
      const q = String(args.query ?? "").slice(0, 120);
      const limit = Math.min(10, Math.max(1, Number(args.limit ?? 6)));
      const inStockOnly = Boolean(args.inStockOnly ?? false);

      const { products } = await runSmartSearch({
        query: q,
        inStockOnly,
        limit,
        logSearch: false,
      });

      for (const item of products) {
        collectedProducts.set(item.id, item);
      }

      return products.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        slug: p.slug,
        price_inr: p.price_paise / 100,
        stock_qty: p.stock_qty,
        short_description: p.short_description,
      }));
    }

    case "get_product_details": {
      const slug = String(args.slug ?? "");
      const snap = await db
        .collection("products")
        .where("slug", "==", slug)
        .where("is_active", "==", true)
        .limit(1)
        .get();

      if (snap.empty) return { error: `Product '${slug}' not found` };
      const doc = snap.docs[0]!;
      const product = { ...(doc.data() as Product), id: doc.id };
      collectedProducts.set(product.id, product);
      return {
        sku: product.sku,
        name: product.name,
        slug: product.slug,
        price_inr: product.price_paise / 100,
        stock_qty: product.stock_qty,
        specs: product.product_specs ?? [],
        electrical: product.product_electrical ?? null,
      };
    }

    case "get_product_electrical_specs": {
      const slug = String(args.slug ?? "");
      const snap = await db.collection("products").where("slug", "==", slug).limit(1).get();
      if (snap.empty) return { error: `Product '${slug}' not found` };
      const p = snap.docs[0]!.data() as Product;
      return {
        name: p.name,
        slug: p.slug,
        electrical: p.product_electrical ?? "No electrical specs recorded (not verified)",
      };
    }

    case "check_compatibility": {
      const slugs = Array.isArray(args.slugs) ? args.slugs.map(String) : [];
      if (slugs.length === 0) return { error: "Provide at least one product slug" };

      const snap = await db.collection("products").where("slug", "in", slugs.slice(0, 10)).get();
      const input = snap.docs.map((d) => {
        const p = d.data() as Product;
        return {
          id: d.id,
          slug: p.slug,
          name: p.name,
          quantity: 1,
          electrical: p.product_electrical ?? null,
        };
      });
      return evaluateCompatibility(input);
    }

    case "get_kit": {
      const slug = String(args.slug ?? "");
      const snap = await db.collection("kits").where("slug", "==", slug).limit(1).get();
      if (snap.empty) return { error: `Kit '${slug}' not found` };
      return { id: snap.docs[0]!.id, ...snap.docs[0]!.data() };
    }

    case "add_to_project": {
      const { user } = await getCurrentUserAndProfile();
      if (!user) return { error: "User must be signed in to add items to a project." };

      const projectId = String(args.projectId ?? "");
      const productSlug = String(args.productSlug ?? "");
      const quantity = Math.max(1, Number(args.quantity ?? 1));

      const projSnap = await db.collection("projects").doc(projectId).get();
      if (!projSnap.exists || projSnap.data()?.user_id !== user.id) {
        return { error: "Project not found or access denied." };
      }

      const prodSnap = await db.collection("products").where("slug", "==", productSlug).limit(1).get();
      if (prodSnap.empty) return { error: `Product '${productSlug}' not found.` };
      const prodDoc = prodSnap.docs[0]!;

      await db
        .collection("project_items")
        .doc(`${projectId}_${prodDoc.id}`)
        .set({
          project_id: projectId,
          product_id: prodDoc.id,
          quantity,
        });
      return { added: true, productName: prodDoc.data().name, quantity };
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}
