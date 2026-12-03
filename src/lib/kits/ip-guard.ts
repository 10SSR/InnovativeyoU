export const DEFAULT_IP_BLOCKLIST = [
  "batman",
  "batmobile",
  "bat-",
  "dark knight",
  "gotham",
  "dc comics",
  "f1",
  "formula 1",
  "formula one",
  "ferrari",
  "mclaren",
  "red bull racing",
  "mercedes-amg petronas",
  "lego",
  "marvel",
  "iron man",
  "spider-man",
  "spiderman",
  "avengers",
  "disney",
  "pixar",
  "pokemon",
  "mario",
  "nintendo",
  "hot wheels",
  "mattel",
  "dji",
] as const;

const INSPIRED_BY_REGEX = /\binspired\s+by\s+[a-z0-9\s-]+/i;

export interface IpCheckResult {
  passed: boolean;
  violations: string[];
}

/**
 * Checks kit/product names, tags, descriptions, and family names against the IP & naming guard.
 * Protected brand/franchise/team names are rejected.
 */
export function checkIpAndNaming(
  fields: {
    name?: string | null;
    slug?: string | null;
    family?: string | null;
    description?: string | null;
    tags?: string[] | null;
    imageAlt?: string | null;
  },
  extraBlocklist: string[] = []
): IpCheckResult {
  const combinedBlocklist = Array.from(
    new Set([...DEFAULT_IP_BLOCKLIST, ...extraBlocklist].map((t) => t.trim().toLowerCase()).filter(Boolean))
  );

  const targets: { label: string; text: string }[] = [
    { label: "name", text: fields.name ?? "" },
    { label: "slug", text: fields.slug ?? "" },
    { label: "family", text: fields.family ?? "" },
    { label: "description", text: fields.description ?? "" },
    { label: "tags", text: (fields.tags ?? []).join(" ") },
    { label: "imageAlt", text: fields.imageAlt ?? "" },
  ];

  const violations: string[] = [];

  for (const { label, text } of targets) {
    if (!text) continue;
    const lower = text.toLowerCase();

    for (const term of combinedBlocklist) {
      // For short terms like "f1" or "bat-", use word-boundary or prefix matching
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re =
        term.endsWith("-")
          ? new RegExp(`(^|\\s)${escaped}`, "i")
          : new RegExp(`\\b${escaped}\\b`, "i");
      if (re.test(lower)) {
        violations.push(`Blocked term "${term}" found in ${label}`);
      }
    }

    if (INSPIRED_BY_REGEX.test(text)) {
      violations.push(`"inspired by ..." phrasing is not allowed in ${label}`);
    }
  }

  return {
    passed: violations.length === 0,
    violations: Array.from(new Set(violations)),
  };
}
