import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const staticRoutes = [
    "",
    "/categories",
    "/kits",
    "/compatibility",
    "/assistant",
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
