const DEFAULT_SITE_URL = "https://www.innovativeyou.in";

/**
 * Resolves the canonical site origin for metadata, robots.txt, and sitemap.xml.
 * Falls back to the production domain when NEXT_PUBLIC_APP_URL is unset or points
 * to localhost outside local development.
 */
export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (configured && !configured.includes("localhost")) {
    return configured;
  }
  if (process.env.NODE_ENV === "development" && configured) {
    return configured;
  }
  return DEFAULT_SITE_URL;
}
