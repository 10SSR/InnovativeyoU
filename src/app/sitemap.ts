import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";
import { getActiveKits, getCategories, getFilteredProducts } from "@/lib/catalogue/queries";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl();
  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/shop",
    "/parts-list",
    "/categories",
    "/kits",
    "/kits/build",
    "/compatibility",
    "/ai",
    "/community",
    "/custom",
    "/print",
    "/about",
    "/blog",
    "/faq",
    "/contact",
    "/legal/shipping",
    "/legal/returns",
    "/legal/privacy",
    "/legal/terms",
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    changeFrequency: route === "" ? "daily" : "weekly",
    priority: route === "" ? 1.0 : 0.7,
  }));

  try {
    const [categories, { products }, kits] = await Promise.all([
      getCategories(),
      getFilteredProducts({ pageSize: 48 }),
      getActiveKits(),
    ]);

    const categoryRoutes: MetadataRoute.Sitemap = categories
      .filter((c) => c.slug)
      .map((c) => ({
        url: `${baseUrl}/categories/${encodeURIComponent(c.slug)}`,
        changeFrequency: "weekly",
        priority: 0.7,
      }));

    const productRoutes: MetadataRoute.Sitemap = products
      .filter((p) => p.slug && p.published !== false && p.is_placeholder !== true)
      .map((p) => ({
        url: `${baseUrl}/products/${encodeURIComponent(p.slug)}`,
        changeFrequency: "weekly",
        priority: 0.8,
      }));

    const kitRoutes: MetadataRoute.Sitemap = kits
      .filter((k) => k.slug)
      .map((k) => ({
        url: `${baseUrl}/kits/${encodeURIComponent(k.slug)}`,
        changeFrequency: "weekly",
        priority: 0.8,
      }));

    return [...staticRoutes, ...categoryRoutes, ...productRoutes, ...kitRoutes];
  } catch {
    return staticRoutes;
  }
}
