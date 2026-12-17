/**
 * Seed 44 InnovativeyoU components from data/products.seed.json into Firestore.
 *
 * Dry run by default. Writes only when --apply is passed.
 * Flags:
 *   --apply           Actually write to Firestore (default: dry run)
 *   --update-prices   Update only price fields on existing products
 *   --only=SKU1,SKU2  Limit sync to specific SKUs
 */
import fs from "node:fs";
import path from "node:path";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { loadAndValidateSeed } from "../src/lib/catalogue/seed-loader.ts";
import { runSeedSync, type SeedStoreAdapter } from "../src/lib/catalogue/seed-sync.ts";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    let v = trimmed.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

function parseArgs(argv: string[]) {
  const apply = argv.includes("--apply");
  const updatePrices = argv.includes("--update-prices");
  const onlyArg = argv.find((a) => a.startsWith("--only="));
  const onlySkus = onlyArg
    ? new Set(
        onlyArg
          .slice("--only=".length)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      )
    : undefined;
  return { apply, updatePrices, onlySkus };
}

async function main() {
  loadEnvLocal();

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    console.error("Missing Firebase Admin credentials in .env.local");
    process.exit(1);
  }

  if (getApps().length === 0) {
    initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  }
  const db = getFirestore();

  const options = parseArgs(process.argv.slice(2));
  const items = loadAndValidateSeed();

  const store: SeedStoreAdapter = {
    getCategory: (catId) => db.collection("categories").doc(catId).get(),
    getProduct: (sku) => db.collection("products").doc(sku).get(),
    getProductCost: (sku) => db.collection("product_costs").doc(sku).get(),
    createBatch: () => {
      const batch = db.batch();
      return {
        set: (collection, docId, data, merge = false) => {
          const ref = db.collection(collection).doc(docId);
          if (merge) batch.set(ref, data, { merge: true });
          else batch.set(ref, data);
        },
        update: (collection, docId, data) => {
          batch.update(db.collection(collection).doc(docId), data);
        },
        commit: async () => {
          await batch.commit();
        },
      };
    },
  };

  const summary = await runSeedSync(items, store, options);

  console.log(`\n=== Seed Products (${summary.dryRun ? "DRY RUN" : "APPLIED"}) ===`);
  console.log(`Total in seed: ${items.length}`);
  console.log(`Categories existing: ${summary.categoriesExisting.length}`);
  console.log(`Categories to create / created (${summary.categoriesCreated.length}):`);
  for (const c of summary.categoriesCreated) console.log(`  - ${c}`);
  console.log(`Created:   ${summary.created.length}`);
  console.log(`Updated:   ${summary.updated.length}`);
  console.log(`Unchanged: ${summary.unchanged.length}`);
  console.log(`Skipped:   ${summary.skipped.length}`);

  const publishedCount = items.filter((i) => i.published).length;
  console.log(`Published in seed: ${publishedCount} | Unpublished in seed: ${summary.unpublished.length}`);
  if (summary.unpublished.length > 0) {
    console.log("Unpublished items (compliance review required):");
    for (const u of summary.unpublished) {
      console.log(`  - ${u.sku}: ${u.name} [${u.reasons.join(", ")}]`);
    }
  }
}

main().catch((err) => {
  console.error("Seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
