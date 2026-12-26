import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getSiteUrl();
  const staticRoutes = [
    "",
    "/shop",
    "/parts-list",
    "/categories",
    "/kits",
    "/kits/build",
    "/compatibility",
    "/ai",
    "/assistant",
    "/custom",
    "/custom/new",
    "/pcb",
    "/print",
    "/search",
    "/about",
    "/blog",
    "/faq",
    "/contact",
    "/legal/shipping",
    "/legal/returns",
    "/legal/privacy",
    "/legal/terms",
  ];

  return staticRoutes.map((route) => ({
    url: `${baseUrl}${route}`,
    changeFrequency: route === "" ? "daily" : "weekly",
    priority: route === "" ? 1.0 : 0.7,
  }));
}
