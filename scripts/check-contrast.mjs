import fs from "node:fs";
import path from "node:path";

const cssPath = path.resolve("src/app/iyu-ui.css");
const css = fs.readFileSync(cssPath, "utf8");

function parseHex(hex) {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance([r, g, b]) {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(parseHex(hexA));
  const l2 = relativeLuminance(parseHex(hexB));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function extractBlock(selectorRegex) {
  const match = css.match(selectorRegex);
  if (!match) throw new Error(`Could not find block matching ${selectorRegex}`);
  const vars = {};
  const body = match[1];
  for (const m of body.matchAll(/(--iyu-[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    vars[m[1]] = m[2].trim();
  }
  return vars;
}

const lightVars = extractBlock(/:root\s*\{([\s\S]*?)\n\}/);
const darkVars = extractBlock(/:root\[data-color-scheme="dark"\]\s*\{([\s\S]*?)\n\}/);

function extractAccentInk(theme, isDark) {
  const prefix = isDark ? `:root\\[data-color-scheme="dark"\\]\\s*\\[data-theme="${theme}"\\]` : `\\[data-theme="${theme}"\\]`;
  const re = new RegExp(`${prefix}\\s*\\{([\\s\\S]*?)\\}`, "m");
  const m = css.match(re);
  if (!m) throw new Error(`Missing accent block for ${theme} (dark=${isDark})`);
  const ink = m[1].match(/--iyu-accent-ink\s*:\s*(#[0-9a-fA-F]{3,8})/);
  if (!ink) throw new Error(`Missing --iyu-accent-ink for ${theme} (dark=${isDark})`);
  return ink[1];
}

const checks = [
  // Light mode pairs (against --iyu-bg-1 / --iyu-bg-2 / --iyu-input-bg)
  { mode: "light", name: "ink on bg-1", fg: lightVars["--iyu-ink"], bg: lightVars["--iyu-bg-1"], min: 4.5 },
  { mode: "light", name: "ink-2 on bg-1", fg: lightVars["--iyu-ink-2"], bg: lightVars["--iyu-bg-1"], min: 4.5 },
  { mode: "light", name: "muted on bg-1", fg: lightVars["--iyu-muted"], bg: lightVars["--iyu-bg-1"], min: 4.5 },
  { mode: "light", name: "ink on bg-2", fg: lightVars["--iyu-ink"], bg: lightVars["--iyu-bg-2"], min: 4.5 },
  { mode: "light", name: "navy-fg on navy", fg: lightVars["--iyu-navy-fg"], bg: lightVars["--iyu-navy"], min: 4.5 },
  { mode: "light", name: "accent-ink on bg-1", fg: lightVars["--iyu-accent-ink"], bg: lightVars["--iyu-bg-1"], min: 4.5 },
  { mode: "light", name: "danger on bg-1", fg: lightVars["--iyu-danger"], bg: lightVars["--iyu-bg-1"], min: 4.5 },
  { mode: "light", name: "warn on bg-1", fg: lightVars["--iyu-warn"], bg: lightVars["--iyu-bg-1"], min: 4.5 },
  { mode: "light", name: "ok-ink on bg-1", fg: lightVars["--iyu-ok-ink"], bg: lightVars["--iyu-bg-1"], min: 4.5 },
  { mode: "light", name: "icon on bg-1 (UI/icon)", fg: lightVars["--iyu-icon"], bg: lightVars["--iyu-bg-1"], min: 3.0 },

  // Dark mode pairs (against --iyu-bg-1 / --iyu-solid-panel)
  { mode: "dark", name: "ink on bg-1", fg: darkVars["--iyu-ink"], bg: darkVars["--iyu-bg-1"], min: 4.5 },
  { mode: "dark", name: "ink-2 on bg-1", fg: darkVars["--iyu-ink-2"], bg: darkVars["--iyu-bg-1"], min: 4.5 },
  { mode: "dark", name: "muted on bg-1", fg: darkVars["--iyu-muted"], bg: darkVars["--iyu-bg-1"], min: 4.5 },
  { mode: "dark", name: "ink on solid-panel", fg: darkVars["--iyu-ink"], bg: darkVars["--iyu-solid-panel"], min: 4.5 },
  { mode: "dark", name: "muted on solid-panel", fg: darkVars["--iyu-muted"], bg: darkVars["--iyu-solid-panel"], min: 4.5 },
  { mode: "dark", name: "navy-fg on navy", fg: darkVars["--iyu-navy-fg"], bg: darkVars["--iyu-navy"], min: 4.5 },
  { mode: "dark", name: "accent-ink on bg-1", fg: darkVars["--iyu-accent-ink"], bg: darkVars["--iyu-bg-1"], min: 4.5 },
  { mode: "dark", name: "danger on solid-panel", fg: darkVars["--iyu-danger"], bg: darkVars["--iyu-solid-panel"], min: 4.5 },
  { mode: "dark", name: "warn on solid-panel", fg: darkVars["--iyu-warn"], bg: darkVars["--iyu-solid-panel"], min: 4.5 },
  { mode: "dark", name: "ok-ink on solid-panel", fg: darkVars["--iyu-ok-ink"], bg: darkVars["--iyu-solid-panel"], min: 4.5 },
  { mode: "dark", name: "icon on bg-1 (UI/icon)", fg: darkVars["--iyu-icon"], bg: darkVars["--iyu-bg-1"], min: 3.0 },
];

for (const theme of ["kits", "ai", "checker", "learn"]) {
  checks.push({
    mode: "light",
    name: `[data-theme="${theme}"] accent-ink on bg-1`,
    fg: extractAccentInk(theme, false),
    bg: lightVars["--iyu-bg-1"],
    min: 4.5,
  });
  checks.push({
    mode: "dark",
    name: `[data-theme="${theme}"] accent-ink on solid-panel`,
    fg: extractAccentInk(theme, true),
    bg: darkVars["--iyu-solid-panel"],
    min: 4.5,
  });
}

let failed = 0;
for (const c of checks) {
  const ratio = contrastRatio(c.fg, c.bg);
  const ok = ratio >= c.min;
  if (!ok) failed++;
  console.log(
    `${ok ? "PASS" : "FAIL"} [${c.mode}] ${c.name}: ${ratio.toFixed(2)}:1 (min ${c.min}:1) [${c.fg} on ${c.bg}]`
  );
}

if (failed > 0) {
  console.error(`\n${failed} contrast check(s) failed.`);
  process.exit(1);
}
console.log(`\nAll ${checks.length} contrast checks passed.`);
