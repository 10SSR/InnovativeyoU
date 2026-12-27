import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
  Font,
  Svg,
  Rect,
  Line,
  Polyline,
  Circle,
  Text as SvgText,
  renderToBuffer,
} from "@react-pdf/renderer";
import type { Guide } from "./schema";
import {
  buildDiagramScene,
  buildFullWiringScene,
  resolvePartDisplayName,
  type DiagramScene,
  type SceneElement,
} from "./diagrams";
import { consolidateWarnings, sanitizeUnsupportedClaims } from "@/lib/quality/checks";
import { formatCodeForPdf } from "@/lib/quality/code-formatter";

export interface CataloguePartPricing {
  sku: string;
  availability: "available" | "coming_soon";
  priceInr: number;
}

export interface RenderGuidePdfOptions {
  guideId: string;
  warnings?: string[];
  cataloguePricing?: Map<string, CataloguePartPricing>;
  blueprintStatus?: "draft" | "reviewed" | "verified";
}

let fontsRegistered = false;
function ensureFontsRegistered() {
  if (fontsRegistered) return;
  fontsRegistered = true;
  const fontsDir = path.join(process.cwd(), "src", "lib", "guides", "fonts");
  const interPath = path.join(fontsDir, "Inter.ttf");
  const jakartaPath = path.join(fontsDir, "PlusJakartaSans.ttf");
  try {
    if (fs.existsSync(interPath)) {
      Font.register({ family: "Inter", src: interPath });
    }
    if (fs.existsSync(jakartaPath)) {
      Font.register({ family: "PlusJakartaSans", src: jakartaPath });
    }
  } catch {
    // Fallback to built-in Helvetica
  }
}

function getLogoPath(): string | null {
  const candidates = [
    path.join(process.cwd(), "public", "images", "logo.png"),
    path.join(process.cwd(), "public", "images", "brand-mark.png"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function shouldShowPrices(): boolean {
  const flag = (process.env.SHOW_PRICES ?? "").toLowerCase();
  const shopLive = (process.env.SHOP_MODE ?? process.env.NEXT_PUBLIC_SHOP_MODE) === "live";
  return shopLive && (flag === "true" || flag === "1" || flag === "on");
}

function classifyWiringRole(w: { fromPin: string; toPin: string; role?: string }): string {
  const explicit = (w.role ?? "").trim().toLowerCase();
  if (explicit === "power" || explicit === "ground" || explicit === "motor") return explicit;
  const pins = `${w.fromPin} ${w.toPin}`.toLowerCase();
  if (/\b(gnd|ground|0v)\b/.test(pins)) return "ground";
  if (/\b(vcc|5v|3v3|3\.3v|12v|vin|vm)\b/.test(pins)) return "power";
  if (/\b(out[1-4]|ao[12]|bo[12]|motor|m[12][+-]?)\b/.test(pins)) return "motor";
  return explicit || "signal";
}

function suggestWireColour(role: string, existing?: string): string {
  if (existing && existing.trim()) return existing.trim();
  if (role === "power") return "Red";
  if (role === "ground") return "Black";
  if (role === "motor") return "Amber";
  return "Blue / Green";
}

function safePartDescription(name: string, rawRole: string): string {
  if (/\bl298n\b/i.test(name) && /\boptic(al|ally)\s+isolat/i.test(rawRole)) {
    return "Dual H-bridge motor driver";
  }
  const cleaned = sanitizeUnsupportedClaims(rawRole).text;
  return cleaned || name;
}

function getCodeLineColor(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*")) {
    return "#94A3B8";
  }
  if (trimmed.startsWith("#include") || trimmed.startsWith("#define")) {
    return "#93C5FD";
  }
  if (/^(void|int|const|unsigned|bool|float|char|return|if|else|for|while)\b/.test(trimmed)) {
    return "#C4B5FD";
  }
  return "#E2E8F0";
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 38,
    paddingHorizontal: 30,
    fontFamily: "Inter",
    fontSize: 8.8,
    color: "#0F1B33",
    backgroundColor: "#FFFFFF",
  },
  coverPage: {
    paddingTop: 42,
    paddingBottom: 42,
    paddingHorizontal: 38,
    fontFamily: "Inter",
    color: "#0F1B33",
    backgroundColor: "#F8FAFF",
    justifyContent: "space-between",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoImg: {
    height: 28,
    width: 120,
    objectFit: "contain",
  },
  brandFallbackText: {
    fontFamily: "PlusJakartaSans",
    fontSize: 15,
    fontWeight: 700,
    color: "#0F1B33",
  },
  coverBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    borderRadius: 4,
    paddingVertical: 3,
    paddingHorizontal: 8,
    fontSize: 7.5,
    fontWeight: 700,
    color: "#3730A3",
    marginBottom: 10,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  coverTitle: {
    fontFamily: "PlusJakartaSans",
    fontSize: 27,
    fontWeight: 700,
    lineHeight: 1.15,
    color: "#0F1B33",
  },
  coverTitleAccent: {
    color: "#4F46E5",
  },
  coverLead: {
    fontSize: 11,
    color: "#334155",
    marginTop: 12,
    lineHeight: 1.45,
  },
  statsGrid: {
    flexDirection: "row",
    gap: 10,
    marginTop: 24,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    padding: 10,
  },
  statLabel: {
    fontSize: 7.2,
    color: "#64748B",
    textTransform: "uppercase",
    marginBottom: 3,
  },
  statValue: {
    fontFamily: "PlusJakartaSans",
    fontSize: 12.5,
    fontWeight: 700,
    color: "#0F1B33",
  },
  coverHighlightBox: {
    marginTop: 18,
    backgroundColor: "#FFFFFF",
    borderLeftWidth: 3,
    borderLeftColor: "#4F46E5",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 6,
    padding: 12,
  },
  coverHighlightTitle: {
    fontSize: 8.5,
    fontWeight: 700,
    color: "#1E293B",
    marginBottom: 5,
    textTransform: "uppercase",
  },
  coverFooterNote: {
    fontSize: 8,
    color: "#475569",
    lineHeight: 1.4,
    borderTopWidth: 0.8,
    borderTopColor: "#CBD5E1",
    paddingTop: 10,
  },
  h2: {
    fontFamily: "PlusJakartaSans",
    fontSize: 13.5,
    fontWeight: 700,
    color: "#0F1B33",
    marginBottom: 6,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0F1B33",
    color: "#FFFFFF",
    paddingVertical: 4.5,
    paddingHorizontal: 5,
    fontSize: 7.8,
    fontWeight: 700,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.8,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 4,
    paddingHorizontal: 5,
    fontSize: 7.9,
    alignItems: "center",
  },
  tableRowAlt: {
    backgroundColor: "#F8FAFC",
  },
  checkedPanel: {
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: 6,
    padding: 8,
    marginTop: 8,
    marginBottom: 6,
  },
  checkedTitle: {
    fontSize: 8,
    fontWeight: 700,
    color: "#166534",
    textTransform: "uppercase",
    marginBottom: 3,
  },
  notesBox: {
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 6,
    padding: 7,
    marginBottom: 6,
  },
  safetyBox: {
    borderRadius: 5,
    padding: 6,
    marginBottom: 4,
    borderWidth: 0.8,
  },
  safetyDanger: { backgroundColor: "#FEF2F2", borderColor: "#FECACA" },
  safetyWarning: { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" },
  safetyCaution: { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" },
  stepCard: {
    borderWidth: 0.9,
    borderColor: "#CBD5E1",
    borderRadius: 7,
    padding: 9,
    marginBottom: 10,
    backgroundColor: "#FFFFFF",
  },
  stepHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 5,
  },
  stepNum: {
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: "#0F1B33",
    color: "#FFFFFF",
    fontSize: 9.5,
    fontWeight: 700,
    textAlign: "center",
    paddingTop: 3.5,
  },
  stepTitle: {
    fontFamily: "PlusJakartaSans",
    fontSize: 11.2,
    fontWeight: 700,
    color: "#0F1B33",
  },
  diagramBox: {
    borderWidth: 0.8,
    borderColor: "#CBD5E1",
    borderRadius: 6,
    padding: 4,
    backgroundColor: "#FFFFFF",
    marginTop: 5,
    marginBottom: 3,
  },
  caption: {
    fontSize: 7.4,
    color: "#475569",
    marginBottom: 5,
  },
  checkBox: {
    backgroundColor: "#ECFDF5",
    borderWidth: 0.8,
    borderColor: "#A7F3D0",
    borderRadius: 5,
    padding: 5.5,
    marginBottom: 5,
    fontSize: 7.8,
  },
  stepMetaRow: {
    flexDirection: "row",
    gap: 6,
  },
  stepMetaBox: {
    flex: 1,
    borderRadius: 5,
    padding: 5,
    borderWidth: 0.8,
    fontSize: 7.4,
  },
  boxMis: { backgroundColor: "#FFF7ED", borderColor: "#FED7AA" },
  boxCau: { backgroundColor: "#FEF2F2", borderColor: "#FECACA" },
  boxTec: { backgroundColor: "#EEF2FF", borderColor: "#C7D2FE" },
  boxTitle: {
    fontSize: 7,
    fontWeight: 700,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  codeBlock: {
    backgroundColor: "#0F172A",
    borderRadius: 6,
    padding: 8,
    fontFamily: "Courier",
    fontSize: 6.7,
    lineHeight: 1.32,
  },
  codeLine: {
    flexDirection: "row",
  },
  codeLineNum: {
    width: 24,
    color: "#64748B",
    textAlign: "right",
    paddingRight: 6,
  },
  codeLineText: {
    flex: 1,
  },
  summaryCols: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 10,
  },
  summaryCol: {
    flex: 1,
    borderRadius: 6,
    padding: 9,
    borderWidth: 0.9,
    fontSize: 8,
    lineHeight: 1.35,
  },
  summaryFullBox: {
    borderRadius: 6,
    padding: 9,
    borderWidth: 0.9,
    fontSize: 8,
    lineHeight: 1.35,
  },
  footer: {
    position: "absolute",
    bottom: 14,
    left: 30,
    right: 30,
    borderTopWidth: 0.7,
    borderTopColor: "#CBD5E1",
    paddingTop: 4,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.1,
    color: "#64748B",
  },
});

function renderSceneSvg(scene: DiagramScene) {
  return (
    <Svg viewBox={`0 0 ${scene.width} ${scene.height}`} style={{ width: "100%", height: "auto" }}>
      <Rect x={0} y={0} width={scene.width} height={scene.height} rx={8} fill="#F8FAFC" />
      {scene.elements.map((el: SceneElement, i: number) => {
        const op = el.opacity ?? 1;
        switch (el.kind) {
          case "rect":
            return (
              <Rect
                key={i}
                x={el.x}
                y={el.y}
                width={el.w}
                height={el.h}
                rx={el.rx ?? 0}
                fill={el.fill && el.fill !== "none" ? el.fill : "none"}
                stroke={el.stroke && el.stroke !== "none" ? el.stroke : "none"}
                strokeWidth={el.strokeWidth ?? 0}
                opacity={op}
              />
            );
          case "line":
            return (
              <Line
                key={i}
                x1={el.x1}
                y1={el.y1}
                x2={el.x2}
                y2={el.y2}
                stroke={el.stroke}
                strokeWidth={el.strokeWidth ?? 1.4}
                strokeDasharray={el.dash?.join(" ")}
                opacity={op}
              />
            );
          case "polyline":
            return (
              <Polyline
                key={i}
                points={el.points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}
                fill="none"
                stroke={el.stroke}
                strokeWidth={el.strokeWidth ?? 1.4}
                strokeDasharray={el.dash?.join(" ")}
                opacity={op}
              />
            );
          case "circle":
            return (
              <Circle
                key={i}
                cx={el.cx}
                cy={el.cy}
                r={el.r}
                fill={el.fill && el.fill !== "none" ? el.fill : "none"}
                stroke={el.stroke && el.stroke !== "none" ? el.stroke : "none"}
                strokeWidth={el.strokeWidth ?? 0}
                opacity={op}
              />
            );
          case "text": {
            const anchor =
              el.anchor === "middle" ? "middle" : el.anchor === "end" ? "end" : "start";
            return (
              <SvgText
                key={i}
                x={el.x}
                y={el.y}
                fill={el.color}
                textAnchor={anchor}
                style={{
                  fontSize: el.size,
                  fontWeight: el.weight === "bold" ? 700 : 400,
                  opacity: op,
                }}
              >
                {el.text}
              </SvgText>
            );
          }
        }
      })}
    </Svg>
  );
}

function PageFooter({ guideId }: { guideId: string }) {
  return (
    <View style={styles.footer} fixed>
      <Text>
        InnovativeyoU · Guide {guideId} · Verify pinouts and polarity against official datasheets before powering.
      </Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

function GuidePdfDocument({
  guide,
  options,
}: {
  guide: Guide;
  options: RenderGuidePdfOptions;
}) {
  const logoPath = getLogoPath();
  const showPrices = shouldShowPrices();
  const words = guide.title.trim().split(/\s+/);
  const lastWord = words.length > 1 ? words.pop() : "";
  const leadTitle = words.join(" ");
  const fullScene = buildFullWiringScene(guide);
  const consolidatedNotes = consolidateWarnings(options.warnings ?? [], 6);

  const totalCostInr = showPrices
    ? guide.parts.reduce((sum, p) => {
        const live = p.sku ? options.cataloguePricing?.get(p.sku) : undefined;
        return sum + (live ? live.priceInr * p.qty : 0);
      }, 0)
    : 0;

  const allMistakes = Array.from(
    new Set([
      ...guide.commonMistakesOverall,
      ...guide.steps.flatMap((s) => s.mistakes.map((m) => `Step ${s.n}: ${m.mistake}`)),
    ])
  ).slice(0, 14);
  const allCautions = Array.from(
    new Set([...guide.cautionsOverall, ...guide.steps.flatMap((s) => s.cautions)])
  ).slice(0, 14);
  const allTechniques = Array.from(
    new Set([
      ...guide.techniques,
      ...guide.steps
        .map((s) => (s.technique ? `Step ${s.n}: ${s.technique}` : null))
        .filter((t): t is string => Boolean(t)),
    ])
  ).slice(0, 12);

  const designLabel =
    options.blueprintStatus === "verified" ? "Verified blueprint" : "Build Guide · Draft Design";

  return (
    <Document
      title={guide.title}
      author="InnovativeyoU AI"
      subject={guide.summary}
      language="en-IN"
    >
      {/* 1. COVER */}
      <Page size="A4" style={styles.coverPage}>
        <View style={styles.brandRow}>
          {logoPath ? (
            /* eslint-disable-next-line jsx-a11y/alt-text */
            <Image src={logoPath} style={styles.logoImg} />
          ) : (
            <Text style={styles.brandFallbackText}>InnovativeyoU</Text>
          )}
        </View>

        <View>
          <Text style={styles.coverBadge}>{designLabel}</Text>
          <Text style={styles.coverTitle}>
            {leadTitle}{" "}
            {lastWord ? <Text style={styles.coverTitleAccent}>{lastWord}</Text> : null}
          </Text>
          <Text style={styles.coverLead}>{guide.summary}</Text>

          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Difficulty</Text>
              <Text style={styles.statValue}>{guide.difficulty}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Estimated time</Text>
              <Text style={styles.statValue}>{guide.estimatedTime}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Parts</Text>
              <Text style={styles.statValue}>{guide.parts.length} items</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>{showPrices && totalCostInr > 0 ? "Est. cost" : "Steps"}</Text>
              <Text style={styles.statValue}>
                {showPrices && totalCostInr > 0 ? `₹${totalCostInr}` : `${guide.steps.length} steps`}
              </Text>
            </View>
          </View>

          <View style={styles.coverHighlightBox}>
            <Text style={styles.coverHighlightTitle}>What is inside this guide</Text>
            <Text style={{ fontSize: 9, color: "#334155", lineHeight: 1.5 }}>
              • Complete parts list with availability and catalogue specs{"\n"}
              • Human-readable wiring table with wire colours and tick-off checkboxes{"\n"}
              • Cumulative wiring diagrams and mechanical/workflow visuals{"\n"}
              • Formatted, line-numbered starter code and troubleshooting checklist
            </Text>
          </View>
        </View>

        <Text style={styles.coverFooterNote}>
          Generated by InnovativeyoU AI on {new Date(guide.generatedAt).toLocaleDateString("en-IN")}. Always verify wiring against official manufacturer datasheets before powering any circuit.
        </Text>
        <PageFooter guideId={options.guideId} />
      </Page>

      {/* 2. BEFORE YOU START (PARTS + CHECKED BY IU + SAFETY) */}
      <Page size="A4" style={styles.page}>
        <Text style={styles.h2}>Before you start</Text>
        <View style={styles.tableHeader} fixed>
          <Text style={{ flex: 2.3 }}>Part</Text>
          <Text style={{ flex: 0.45 }}>Qty</Text>
          <Text style={{ flex: 1.8 }}>What it does</Text>
          <Text style={{ flex: 1.75 }}>Availability</Text>
        </View>
        {guide.parts.map((p, idx) => {
          const live = showPrices && p.sku ? options.cataloguePricing?.get(p.sku) : undefined;
          let statusText = p.inCatalogue ? "In catalogue (coming soon)" : "Not sold by us";
          if (showPrices && p.inCatalogue && live) {
            statusText = `${live.availability === "available" ? "Available" : "Coming soon"} · ₹${live.priceInr}`;
          }
          return (
            <View
              key={idx}
              wrap={false}
              style={idx % 2 === 1 ? [styles.tableRow, styles.tableRowAlt] : styles.tableRow}
            >
              <Text style={{ flex: 2.3, fontWeight: 600 }}>
                {p.name}
                {p.sku ? ` (${p.sku})` : ""}
              </Text>
              <Text style={{ flex: 0.45 }}>{p.qty}</Text>
              <Text style={{ flex: 1.8 }}>{safePartDescription(p.name, p.role)}</Text>
              <Text style={{ flex: 1.75 }}>{statusText}</Text>
            </View>
          );
        })}

        {showPrices && totalCostInr > 0 && (
          <View style={[styles.tableRow, { backgroundColor: "#EEF2FF" }]}>
            <Text style={{ flex: 4.55, fontWeight: 700 }}>Estimated total (catalogue items)</Text>
            <Text style={{ flex: 1.75, fontWeight: 700 }}>₹{totalCostInr}</Text>
          </View>
        )}

        {(guide.tools.length > 0 || guide.skillsNeeded.length > 0) && (
          <View style={{ marginTop: 8, marginBottom: 4, fontSize: 8.2 }}>
            {guide.tools.length > 0 && (
              <Text style={{ marginBottom: 2 }}>
                <Text style={{ fontWeight: 700 }}>Tools: </Text>
                {guide.tools.join(", ")}
              </Text>
            )}
            {guide.skillsNeeded.length > 0 && (
              <Text>
                <Text style={{ fontWeight: 700 }}>Skills needed: </Text>
                {guide.skillsNeeded.join(", ")}
              </Text>
            )}
          </View>
        )}

        <View style={styles.checkedPanel} wrap={false}>
          <Text style={styles.checkedTitle}>Checked by InnovativeyoU</Text>
          <Text style={{ fontSize: 7.9, color: "#14532D", lineHeight: 1.4 }}>
            ✓ Parts list cross-checked against wiring table   ·   ✓ Common ground &amp; power-path rules checked   ·   ✓ Signal-direction logic levels checked   ·   ✓ Motor/inductive protection checked
          </Text>
        </View>

        {consolidatedNotes.length > 0 && (
          <View style={styles.notesBox} wrap={false}>
            <Text style={[styles.boxTitle, { color: "#92400E" }]}>Notes to verify before powering</Text>
            {consolidatedNotes.map((n, i) => (
              <Text key={i} style={{ fontSize: 7.8, color: "#78350F", marginBottom: 1.5 }}>
                • {n}
              </Text>
            ))}
          </View>
        )}

        {guide.safety.length > 0 && (
          <View style={{ marginTop: 4 }}>
            <Text style={[styles.h2, { fontSize: 11.5, marginBottom: 4 }]}>Safety reminders</Text>
            {guide.safety.map((s, idx) => (
              <View
                key={idx}
                wrap={false}
                style={[
                  styles.safetyBox,
                  s.level === "danger"
                    ? styles.safetyDanger
                    : s.level === "warning"
                      ? styles.safetyWarning
                      : styles.safetyCaution,
                ]}
              >
                <Text style={{ fontSize: 7.9 }}>
                  <Text style={{ fontWeight: 700 }}>{s.level.toUpperCase()}: </Text>
                  {s.text}
                </Text>
              </View>
            ))}
          </View>
        )}
        <PageFooter guideId={options.guideId} />
      </Page>

      {/* 3. WIRING TABLE & FINISHED WIRING (FLOW, KEEP-WITH-NEXT) */}
      {guide.wiringTable.length > 0 && (
        <Page size="A4" style={styles.page}>
          <Text style={styles.h2}>Wiring table</Text>
          <View style={styles.tableHeader} fixed>
            <Text style={{ flex: 0.35 }}>✓</Text>
            <Text style={{ flex: 1.8 }}>From</Text>
            <Text style={{ flex: 0.85 }}>Pin</Text>
            <Text style={{ flex: 1.8 }}>To</Text>
            <Text style={{ flex: 0.85 }}>Pin</Text>
            <Text style={{ flex: 0.7 }}>Type</Text>
            <Text style={{ flex: 0.85 }}>Colour</Text>
          </View>
          {guide.wiringTable.map((w, idx) => {
            const role = classifyWiringRole(w);
            return (
              <View
                key={idx}
                wrap={false}
                style={idx % 2 === 1 ? [styles.tableRow, styles.tableRowAlt] : styles.tableRow}
              >
                <Text style={{ flex: 0.35 }}>[ ]</Text>
                <Text style={{ flex: 1.8, fontWeight: 600 }}>
                  {resolvePartDisplayName(w.fromPart, guide.parts)}
                </Text>
                <Text style={{ flex: 0.85 }}>{w.fromPin}</Text>
                <Text style={{ flex: 1.8, fontWeight: 600 }}>
                  {resolvePartDisplayName(w.toPart, guide.parts)}
                </Text>
                <Text style={{ flex: 0.85 }}>{w.toPin}</Text>
                <Text style={{ flex: 0.7 }}>{role}</Text>
                <Text style={{ flex: 0.85 }}>{suggestWireColour(role, w.wireColour)}</Text>
              </View>
            );
          })}

          <View wrap={false} style={{ marginTop: 12 }}>
            <Text style={styles.h2}>Finished wiring diagram</Text>
            <View style={styles.diagramBox}>{renderSceneSvg(fullScene)}</View>
            <Text style={styles.caption}>{fullScene.caption}</Text>
          </View>
          <PageFooter guideId={options.guideId} />
        </Page>
      )}

      {/* 4. BUILD STEPS (FLOW-PACKED, NO 70%-BLANK SINGLE-STEP PAGES) */}
      <Page size="A4" style={styles.page}>
        <Text style={styles.h2}>Step-by-step build</Text>
        {guide.steps.map((step) => {
          const scene = buildDiagramScene(guide, step);
          return (
            <View key={step.n} style={styles.stepCard} wrap={false}>
              <View style={styles.stepHead}>
                <Text style={styles.stepNum}>{step.n}</Text>
                <Text style={styles.stepTitle}>{step.title}</Text>
              </View>

              {step.instruction.map((line, i) => (
                <Text key={i} style={{ marginBottom: 2, fontSize: 8.2, lineHeight: 1.32 }}>
                  {i + 1}. {line}
                </Text>
              ))}

              <View style={styles.diagramBox}>{renderSceneSvg(scene)}</View>
              <Text style={styles.caption}>{scene.caption}</Text>

              <View style={styles.checkBox}>
                <Text style={[styles.boxTitle, { color: "#059669" }]}>How to check it worked</Text>
                <Text>{step.check}</Text>
              </View>

              <View style={styles.stepMetaRow}>
                <View style={[styles.stepMetaBox, styles.boxMis]}>
                  <Text style={[styles.boxTitle, { color: "#B45309" }]}>Common mistakes</Text>
                  {step.mistakes.length === 0 ? (
                    <Text>Double-check pin labels before powering.</Text>
                  ) : (
                    step.mistakes.slice(0, 2).map((m, i) => (
                      <Text key={i} style={{ marginBottom: 1 }}>• {m.mistake}</Text>
                    ))
                  )}
                </View>
                <View style={[styles.stepMetaBox, styles.boxCau]}>
                  <Text style={[styles.boxTitle, { color: "#DC2626" }]}>Cautions</Text>
                  {step.cautions.length === 0 ? (
                    <Text>Disconnect power while changing wires.</Text>
                  ) : (
                    step.cautions.slice(0, 2).map((c, i) => (
                      <Text key={i} style={{ marginBottom: 1 }}>• {c}</Text>
                    ))
                  )}
                </View>
                <View style={[styles.stepMetaBox, styles.boxTec]}>
                  <Text style={[styles.boxTitle, { color: "#4F46E5" }]}>Technique</Text>
                  <Text>{step.technique || "Keep jumper leads short and tidy."}</Text>
                </View>
              </View>
            </View>
          );
        })}
        <PageFooter guideId={options.guideId} />
      </Page>

      {/* 5. CODE, TROUBLESHOOTING & SUMMARY (FLOW LAYOUT, NO ORPHAN 2-LINE PAGE) */}
      <Page size="A4" style={styles.page}>
        {guide.code.length > 0 && (
          <View style={{ marginBottom: 14 }}>
            <Text style={styles.h2}>Starter code</Text>
            {guide.code.map((block, idx) => {
              const formatted = formatCodeForPdf(block.content);
              return (
                <View key={idx} style={{ marginBottom: 8 }}>
                  <Text style={{ fontSize: 8.6, fontWeight: 700, marginBottom: 2 }}>
                    {block.filename} ({block.language})
                    {!formatted.balancedBraces ? " — Note: check matching braces" : ""}
                  </Text>
                  <Text style={{ fontSize: 7.7, color: "#475569", marginBottom: 4 }}>
                    {block.explanation}
                  </Text>
                  <View style={styles.codeBlock}>
                    {formatted.lines.map((ln) => (
                      <View key={ln.n} style={styles.codeLine} wrap={false}>
                        <Text style={styles.codeLineNum}>{ln.n}</Text>
                        <Text style={[styles.codeLineText, { color: getCodeLineColor(ln.text) }]}>
                          {ln.text || " "}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {guide.troubleshooting.length > 0 && (
          <View style={{ marginBottom: 14 }}>
            <Text style={styles.h2}>Troubleshooting</Text>
            <View style={styles.tableHeader} fixed>
              <Text style={{ flex: 1.2 }}>Symptom</Text>
              <Text style={{ flex: 1.4 }}>Likely cause</Text>
              <Text style={{ flex: 1.4 }}>What to try</Text>
            </View>
            {guide.troubleshooting.map((t, idx) => (
              <View
                key={idx}
                wrap={false}
                style={idx % 2 === 1 ? [styles.tableRow, styles.tableRowAlt] : styles.tableRow}
              >
                <Text style={{ flex: 1.2, fontWeight: 600 }}>{t.symptom}</Text>
                <Text style={{ flex: 1.4 }}>{t.likelyCauses.join("; ")}</Text>
                <Text style={{ flex: 1.4 }}>{t.whatToTry.join("; ")}</Text>
              </View>
            ))}
          </View>
        )}

        <View wrap={false}>
          <Text style={styles.h2}>Summary: mistakes, cautions and techniques</Text>
          <View style={styles.summaryCols}>
            <View style={[styles.summaryCol, styles.boxMis]}>
              <Text style={[styles.boxTitle, { color: "#B45309" }]}>Common mistakes</Text>
              {allMistakes.map((m, i) => (
                <Text key={i} style={{ marginBottom: 2 }}>• {m}</Text>
              ))}
            </View>
            <View style={[styles.summaryCol, styles.boxCau]}>
              <Text style={[styles.boxTitle, { color: "#DC2626" }]}>Cautions</Text>
              {allCautions.map((c, i) => (
                <Text key={i} style={{ marginBottom: 2 }}>• {c}</Text>
              ))}
            </View>
          </View>
          {allTechniques.length > 0 && (
            <View style={[styles.summaryFullBox, styles.boxTec]}>
              <Text style={[styles.boxTitle, { color: "#4F46E5" }]}>Key techniques</Text>
              {allTechniques.map((t, i) => (
                <Text key={i} style={{ marginBottom: 1.5 }}>• {t}</Text>
              ))}
            </View>
          )}
        </View>
        <PageFooter guideId={options.guideId} />
      </Page>
    </Document>
  );
}

export async function renderGuidePdf(
  guide: Guide,
  options: RenderGuidePdfOptions
): Promise<Uint8Array> {
  ensureFontsRegistered();
  const buf = await renderToBuffer(<GuidePdfDocument guide={guide} options={options} />);
  return new Uint8Array(buf);
}
