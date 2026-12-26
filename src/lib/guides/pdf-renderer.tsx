import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  Document,
  Page,
  Text,
  View,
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
  type DiagramScene,
  type SceneElement,
} from "./diagrams";

export interface CataloguePartPricing {
  sku: string;
  availability: "available" | "coming_soon";
  priceInr: number;
}

export interface RenderGuidePdfOptions {
  guideId: string;
  warnings?: string[];
  cataloguePricing?: Map<string, CataloguePartPricing>;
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

const styles = StyleSheet.create({
  page: {
    paddingTop: 34,
    paddingBottom: 42,
    paddingHorizontal: 32,
    fontFamily: "Inter",
    fontSize: 9.5,
    color: "#0F1B33",
    backgroundColor: "#FFFFFF",
  },
  coverPage: {
    paddingTop: 40,
    paddingBottom: 44,
    paddingHorizontal: 36,
    fontFamily: "Inter",
    color: "#0F1B33",
    backgroundColor: "#F5F7FF",
    justifyContent: "space-between",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandMark: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: "#6366F1",
  },
  brandName: {
    fontFamily: "PlusJakartaSans",
    fontSize: 14,
    fontWeight: 700,
    color: "#0F1B33",
  },
  coverEyebrow: {
    fontSize: 8.5,
    letterSpacing: 1,
    color: "#475569",
    marginBottom: 8,
  },
  coverTitle: {
    fontFamily: "PlusJakartaSans",
    fontSize: 28,
    fontWeight: 700,
    lineHeight: 1.15,
    color: "#0F1B33",
  },
  coverTitleAccent: {
    color: "#6366F1",
  },
  coverLead: {
    fontSize: 11.5,
    color: "#334155",
    marginTop: 12,
    lineHeight: 1.45,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 16,
  },
  chip: {
    borderWidth: 1,
    borderColor: "#C7D2FE",
    backgroundColor: "#FFFFFF",
    borderRadius: 99,
    paddingVertical: 4,
    paddingHorizontal: 10,
    fontSize: 8.5,
    fontWeight: 600,
    color: "#1E293B",
  },
  coverFooterNote: {
    fontSize: 8.5,
    color: "#475569",
    lineHeight: 1.4,
  },
  h2: {
    fontFamily: "PlusJakartaSans",
    fontSize: 15,
    fontWeight: 700,
    color: "#0F1B33",
    marginBottom: 8,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#101A33",
    color: "#FFFFFF",
    paddingVertical: 5,
    paddingHorizontal: 6,
    fontSize: 8.5,
    fontWeight: 700,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 5,
    paddingHorizontal: 6,
    fontSize: 8.5,
  },
  tableRowAlt: {
    backgroundColor: "#F8FAFC",
  },
  safetyBox: {
    borderRadius: 6,
    padding: 8,
    marginBottom: 6,
    borderWidth: 1,
  },
  safetyDanger: { backgroundColor: "#FEF2F2", borderColor: "#FECACA" },
  safetyWarning: { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" },
  safetyCaution: { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" },
  noteViolet: {
    borderLeftWidth: 3,
    borderLeftColor: "#7C3AED",
    backgroundColor: "#F5F3FF",
    padding: 8,
    borderRadius: 4,
    marginTop: 6,
    fontSize: 8.5,
    color: "#334155",
  },
  stepHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  stepNum: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#101A33",
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: 700,
    textAlign: "center",
    paddingTop: 5,
  },
  diagramBox: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    padding: 6,
    backgroundColor: "#FFFFFF",
    marginTop: 6,
    marginBottom: 4,
  },
  caption: {
    fontSize: 8,
    color: "#475569",
    marginBottom: 6,
  },
  checkBox: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 6,
    padding: 7,
    marginBottom: 6,
    fontSize: 8.5,
  },
  grid3: {
    flexDirection: "row",
    gap: 6,
  },
  colBox: {
    flex: 1,
    borderRadius: 6,
    padding: 7,
    borderWidth: 1,
    fontSize: 8,
  },
  boxMis: { backgroundColor: "#FFF7ED", borderColor: "#FED7AA" },
  boxCau: { backgroundColor: "#FEF2F2", borderColor: "#FECACA" },
  boxTec: { backgroundColor: "#EEF2FF", borderColor: "#C7D2FE" },
  boxTitle: {
    fontSize: 8,
    fontWeight: 700,
    textTransform: "uppercase",
    marginBottom: 3,
  },
  codeBlock: {
    backgroundColor: "#0F172A",
    color: "#E2E8F0",
    borderRadius: 6,
    padding: 10,
    fontFamily: "Courier",
    fontSize: 7.5,
    lineHeight: 1.35,
  },
  footer: {
    position: "absolute",
    bottom: 16,
    left: 32,
    right: 32,
    borderTopWidth: 0.7,
    borderTopColor: "#CBD5E1",
    paddingTop: 5,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.5,
    color: "#64748B",
  },
});

function renderSceneSvg(scene: DiagramScene) {
  return (
    <Svg viewBox={`0 0 ${scene.width} ${scene.height}`} style={{ width: "100%", height: "auto" }}>
      <Rect x={0} y={0} width={scene.width} height={scene.height} rx={10} fill="#F8FAFC" />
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
                strokeWidth={el.strokeWidth ?? 1.5}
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
                strokeWidth={el.strokeWidth ?? 1.5}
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
        InnovativeyoU · Guide {guideId} · AI-generated. Verify before powering. Not a substitute for datasheets.
      </Text>
      <Text
        render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
      />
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
  const words = guide.title.trim().split(/\s+/);
  const lastWord = words.length > 1 ? words.pop() : "";
  const leadTitle = words.join(" ");
  const fullScene = buildFullWiringScene(guide);

  const allMistakes = Array.from(
    new Set([
      ...guide.commonMistakesOverall,
      ...guide.steps.flatMap((s) => s.mistakes.map((m) => `Step ${s.n}: ${m.mistake}`)),
    ])
  );
  const allCautions = Array.from(
    new Set([...guide.cautionsOverall, ...guide.steps.flatMap((s) => s.cautions)])
  );
  const allTechniques = Array.from(
    new Set([
      ...guide.techniques,
      ...guide.steps
        .map((s) => (s.technique ? `Step ${s.n}: ${s.technique}` : null))
        .filter((t): t is string => Boolean(t)),
    ])
  );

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
          <View style={styles.brandMark} />
          <Text style={styles.brandName}>InnovativeyoU</Text>
        </View>

        <View>
          <Text style={styles.coverEyebrow}>STEP-BY-STEP BUILD GUIDE</Text>
          <Text style={styles.coverTitle}>
            {leadTitle}{" "}
            {lastWord ? <Text style={styles.coverTitleAccent}>{lastWord}</Text> : null}
          </Text>
          <Text style={styles.coverLead}>{guide.summary}</Text>
          <View style={styles.chipsRow}>
            <Text style={styles.chip}>Difficulty: {guide.difficulty}</Text>
            <Text style={styles.chip}>Time: {guide.estimatedTime}</Text>
            <Text style={styles.chip}>{guide.steps.length} steps · diagram after every step</Text>
          </View>
        </View>

        <Text style={styles.coverFooterNote}>
          Generated by InnovativeyoU AI on {new Date(guide.generatedAt).toLocaleDateString("en-IN")}. Verify wiring against official datasheets before powering any build.
        </Text>
        <PageFooter guideId={options.guideId} />
      </Page>

      {/* 2. BEFORE YOU START */}
      <Page size="A4" style={styles.page}>
        <Text style={styles.h2}>Before you start</Text>
        <View style={styles.tableHeader}>
          <Text style={{ flex: 2.2 }}>Part</Text>
          <Text style={{ flex: 0.5 }}>Qty</Text>
          <Text style={{ flex: 1.8 }}>What it does</Text>
          <Text style={{ flex: 1.8 }}>Spec to look for / Status</Text>
        </View>
        {guide.parts.map((p, idx) => {
          const shopLive = (process.env.SHOP_MODE ?? process.env.NEXT_PUBLIC_SHOP_MODE) === "live";
          const live = shopLive && p.sku ? options.cataloguePricing?.get(p.sku) : undefined;
          let catText = "Coming soon — Not sold by us yet";
          if (shopLive && p.inCatalogue && live) {
            catText = `${live.availability === "available" ? "Available" : "Coming soon"} · Rs. ${live.priceInr} (incl. GST)`;
          }
          return (
            <View
              key={idx}
              style={idx % 2 === 1 ? [styles.tableRow, styles.tableRowAlt] : styles.tableRow}
            >
              <Text style={{ flex: 2.2 }}>{p.sku ? `${p.name} [${p.sku}]` : p.name}</Text>
              <Text style={{ flex: 0.5 }}>{p.qty}</Text>
              <Text style={{ flex: 1.8 }}>{p.role}</Text>
              <Text style={{ flex: 1.8 }}>{catText}</Text>
            </View>
          );
        })}

        {guide.tools.length > 0 && (
          <Text style={{ marginTop: 10, fontSize: 9 }}>
            <Text style={{ fontWeight: 700 }}>Tools: </Text>
            {guide.tools.join(", ")}
          </Text>
        )}
        {guide.skillsNeeded.length > 0 && (
          <Text style={{ marginTop: 4, fontSize: 9 }}>
            <Text style={{ fontWeight: 700 }}>Skills needed: </Text>
            {guide.skillsNeeded.join(", ")}
          </Text>
        )}

        <Text style={[styles.h2, { marginTop: 14 }]}>Safety first</Text>
        {options.warnings && options.warnings.length > 0 && (
          <View style={[styles.safetyBox, styles.safetyWarning]}>
            <Text style={{ fontWeight: 700, fontSize: 8.5, marginBottom: 2 }}>VALIDATION WARNINGS</Text>
            {options.warnings.map((w, i) => (
              <Text key={i} style={{ fontSize: 8.5 }}>• {w}</Text>
            ))}
          </View>
        )}
        {guide.safety.map((s, idx) => (
          <View
            key={idx}
            style={[
              styles.safetyBox,
              s.level === "danger"
                ? styles.safetyDanger
                : s.level === "warning"
                  ? styles.safetyWarning
                  : styles.safetyCaution,
            ]}
          >
            <Text style={{ fontSize: 8.5 }}>
              <Text style={{ fontWeight: 700 }}>{s.level.toUpperCase()}: </Text>
              {s.text}
            </Text>
          </View>
        ))}

        <View style={styles.noteViolet}>
          <Text>
            The mistakes listed in this guide are common mistakes from general electronics practice. They are not statistics from our own users.
          </Text>
        </View>
        <PageFooter guideId={options.guideId} />
      </Page>

      {/* 3. WIRING TABLE & FINISHED WIRING */}
      {guide.wiringTable.length > 0 && (
        <Page size="A4" style={styles.page}>
          <Text style={styles.h2}>Wiring table</Text>
          <View style={styles.tableHeader}>
            <Text style={{ flex: 1.5 }}>From</Text>
            <Text style={{ flex: 1 }}>Pin</Text>
            <Text style={{ flex: 1.5 }}>To</Text>
            <Text style={{ flex: 1 }}>Pin</Text>
            <Text style={{ flex: 0.9 }}>Type</Text>
          </View>
          {guide.wiringTable.map((w, idx) => (
            <View
              key={idx}
              style={idx % 2 === 1 ? [styles.tableRow, styles.tableRowAlt] : styles.tableRow}
            >
              <Text style={{ flex: 1.5 }}>{w.fromPart}</Text>
              <Text style={{ flex: 1 }}>{w.fromPin}</Text>
              <Text style={{ flex: 1.5 }}>{w.toPart}</Text>
              <Text style={{ flex: 1 }}>{w.toPin}</Text>
              <Text style={{ flex: 0.9 }}>{w.role ?? "signal"}</Text>
            </View>
          ))}

          <Text style={[styles.h2, { marginTop: 12 }]}>Finished wiring</Text>
          <View style={styles.diagramBox}>{renderSceneSvg(fullScene)}</View>
          <Text style={styles.caption}>{fullScene.caption}</Text>
          <PageFooter guideId={options.guideId} />
        </Page>
      )}

      {/* 4. ONE PAGE PER STEP */}
      {guide.steps.map((step) => {
        const scene = buildDiagramScene(guide, step);
        return (
          <Page key={step.n} size="A4" style={styles.page}>
            <View style={styles.stepHead}>
              <Text style={styles.stepNum}>{step.n}</Text>
              <Text style={[styles.h2, { marginBottom: 0 }]}>{step.title}</Text>
            </View>

            {step.instruction.map((line, i) => (
              <Text key={i} style={{ marginBottom: 3, fontSize: 9.2 }}>
                {i + 1}. {line}
              </Text>
            ))}

            <View style={styles.diagramBox}>{renderSceneSvg(scene)}</View>
            <Text style={styles.caption}>{scene.caption}</Text>

            <View style={styles.checkBox}>
              <Text style={[styles.boxTitle, { color: "#059669" }]}>How to check it worked</Text>
              <Text>{step.check}</Text>
            </View>

            <View style={styles.grid3}>
              <View style={[styles.colBox, styles.boxMis]}>
                <Text style={[styles.boxTitle, { color: "#B45309" }]}>Common mistakes</Text>
                {step.mistakes.length === 0 ? (
                  <Text>No special note.</Text>
                ) : (
                  step.mistakes.map((m, i) => (
                    <Text key={i} style={{ marginBottom: 2 }}>
                      • {m.mistake}
                    </Text>
                  ))
                )}
              </View>
              <View style={[styles.colBox, styles.boxCau]}>
                <Text style={[styles.boxTitle, { color: "#DC2626" }]}>Cautions</Text>
                {step.cautions.length === 0 ? (
                  <Text>Verify polarity before powering.</Text>
                ) : (
                  step.cautions.map((c, i) => (
                    <Text key={i} style={{ marginBottom: 2 }}>
                      • {c}
                    </Text>
                  ))
                )}
              </View>
              <View style={[styles.colBox, styles.boxTec]}>
                <Text style={[styles.boxTitle, { color: "#4F46E5" }]}>Technique</Text>
                <Text>{step.technique || "Keep leads neat and short."}</Text>
              </View>
            </View>
            <PageFooter guideId={options.guideId} />
          </Page>
        );
      })}

      {/* 5. CODE */}
      {guide.code.length > 0 && (
        <Page size="A4" style={styles.page}>
          <Text style={styles.h2}>Code</Text>
          {guide.code.map((block, idx) => (
            <View key={idx} style={{ marginBottom: 10 }}>
              <Text style={{ fontSize: 9.5, fontWeight: 700, marginBottom: 3 }}>
                {block.filename} ({block.language})
              </Text>
              <Text style={{ fontSize: 8.5, color: "#475569", marginBottom: 5 }}>
                {block.explanation}
              </Text>
              <View style={styles.codeBlock}>
                <Text>{block.content}</Text>
              </View>
            </View>
          ))}
          <PageFooter guideId={options.guideId} />
        </Page>
      )}

      {/* 6. TROUBLESHOOTING */}
      {guide.troubleshooting.length > 0 && (
        <Page size="A4" style={styles.page}>
          <Text style={styles.h2}>Troubleshooting</Text>
          <View style={styles.tableHeader}>
            <Text style={{ flex: 1.2 }}>Symptom</Text>
            <Text style={{ flex: 1.4 }}>Likely cause</Text>
            <Text style={{ flex: 1.4 }}>What to try</Text>
          </View>
          {guide.troubleshooting.map((t, idx) => (
            <View
              key={idx}
              style={idx % 2 === 1 ? [styles.tableRow, styles.tableRowAlt] : styles.tableRow}
            >
              <Text style={{ flex: 1.2, fontWeight: 600 }}>{t.symptom}</Text>
              <Text style={{ flex: 1.4 }}>{t.likelyCauses.join("; ")}</Text>
              <Text style={{ flex: 1.4 }}>{t.whatToTry.join("; ")}</Text>
            </View>
          ))}
          <PageFooter guideId={options.guideId} />
        </Page>
      )}

      {/* 7. SUMMARY */}
      <Page size="A4" style={styles.page}>
        <Text style={styles.h2}>Summary: mistakes, cautions and techniques</Text>
        <View style={[styles.colBox, styles.boxMis, { flex: 0, marginBottom: 6 }]}>
          <Text style={[styles.boxTitle, { color: "#B45309" }]}>Common mistakes</Text>
          {allMistakes.map((m, i) => (
            <Text key={i} style={{ marginBottom: 1.5 }}>• {m}</Text>
          ))}
        </View>
        <View style={[styles.colBox, styles.boxCau, { flex: 0, marginBottom: 6 }]}>
          <Text style={[styles.boxTitle, { color: "#DC2626" }]}>Cautions</Text>
          {allCautions.map((c, i) => (
            <Text key={i} style={{ marginBottom: 1.5 }}>• {c}</Text>
          ))}
        </View>
        <View style={[styles.colBox, styles.boxTec, { flex: 0 }]}>
          <Text style={[styles.boxTitle, { color: "#4F46E5" }]}>Techniques</Text>
          {allTechniques.map((t, i) => (
            <Text key={i} style={{ marginBottom: 1.5 }}>• {t}</Text>
          ))}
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
