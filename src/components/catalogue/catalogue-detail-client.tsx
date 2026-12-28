"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Code2,
  Download,
  Share2,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  buildCatalogueDesign,
  type CatalogueEntry,
} from "@/lib/catalogue200";
import { buildWiringDiagramSvg } from "@/lib/studio/electronics";
import { StudioDrawingSheet } from "@/components/studio/drawing-sheet";
import { toast } from "@/components/ui/toast";

const Studio3DViewer = dynamic(
  () => import("@/components/studio/studio-3d-viewer").then((m) => m.Studio3DViewer),
  { ssr: false, loading: () => <div className="h-[520px] animate-pulse rounded-2xl border border-border bg-surface" /> }
);

const PALETTE = [
  { token: "crimson", label: "Crimson", hex: "#dc2626" },
  { token: "cobalt", label: "Cobalt", hex: "#2563eb" },
  { token: "olive", label: "Olive", hex: "#4d7c0f" },
  { token: "amber", label: "Amber", hex: "#d97706" },
  { token: "teal", label: "Teal", hex: "#0d9488" },
  { token: "slate", label: "Slate", hex: "#64748b" },
  { token: "pearl", label: "Pearl", hex: "#e2e8f0" },
  { token: "stealth", label: "Matte Black", hex: "#1f2937" },
];

export function CatalogueDetailClient({ entry }: { entry: CatalogueEntry }) {
  const router = useRouter();
  const [tab, setTab] = useState<"3d" | "drawing" | "parts" | "code" | "steps">("3d");
  const [colorToken, setColorToken] = useState(entry.colorToken);
  const [scalePct, setScalePct] = useState(100);
  const [hiddenPartIds, setHiddenPartIds] = useState<Set<string>>(() => new Set());
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);

  const customizedEntry = useMemo<CatalogueEntry>(
    () => ({
      ...entry,
      colorToken,
    }),
    [entry, colorToken]
  );

  const built = useMemo(() => {
    const raw = buildCatalogueDesign(customizedEntry);
    const factor = scalePct / 100;
    if (factor === 1) return raw;
    return {
      ...raw,
      spec: {
        ...raw.spec,
        shapes: (raw.spec.shapes ?? []).map((s) => ({
          ...s,
          size: [s.size[0] * factor, s.size[1] * factor, s.size[2] * factor] as [number, number, number],
          position: [s.position[0] * factor, s.position[1] * factor, s.position[2] * factor] as [number, number, number],
        })),
      },
    };
  }, [customizedEntry, scalePct]);

  const handleCustomizeInStudio = () => {
    const projId = `cat-${entry.id}-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    try {
      window.sessionStorage.setItem(
        `iyou_studio_proj:${projId}`,
        JSON.stringify({
          project: {
            id: projId,
            ownerUid: "local",
            title: entry.displayName,
            status: "draft",
            currentVersion: 1,
            approvedVersion: null,
            thumbnailUrl: null,
            createdAt: now,
            updatedAt: now,
          },
          versions: [
            {
              version: 1,
              spec: built.spec,
              changeNote: `Copied from catalogue (${entry.id})`,
              createdBy: "user",
              createdAt: now,
            },
          ],
          activeVersionNum: 1,
          mainMode: "3d",
          leftTab: "parts",
          mobileTab: "3d",
          catalogueByKey: {},
        })
      );
      router.push(`/workspace/studio/${encodeURIComponent(projId)}?view=3d`);
    } catch {
      toast("Could not open Studio copy right now.", { type: "error" });
    }
  };

  const downloadText = (content: string, filename: string, mime = "text/plain") => {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };

  const handleDownloadPartsCsv = () => {
    const rows = [
      ["Part ID", "Name", "Library Key", "Role", "Size (mm)"].join(","),
      ...built.spec.parts.map((p) =>
        [p.id, `"${p.label}"`, p.libraryKey, p.role, `${p.size[0]}x${p.size[1]}x${p.size[2]}`].join(",")
      ),
    ];
    downloadText(rows.join("\n"), `${entry.id}-parts.csv`, "text/csv");
  };

  const handleDownloadWiringSvg = () => {
    const svg = buildWiringDiagramSvg(built.spec, built.netlist);
    downloadText(svg, `${entry.id}-wiring.svg`, "image/svg+xml");
  };

  const handleShare = () => {
    if (typeof window !== "undefined") {
      void navigator.clipboard?.writeText(window.location.href);
      toast("Catalogue link copied!", { type: "success" });
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Link
            href="/catalogue"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface hover:bg-muted/10"
            aria-label="Back to catalogue"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-2xl font-bold">{entry.displayName}</h1>
              <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                {entry.status === "verified" ? "Verified" : "Draft"}
              </span>
              <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted">
                {entry.categoryLabel} · {entry.difficulty}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">{entry.disclaimer} · Shop coming soon (no prices or cart).</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs hover:bg-muted/10"
          >
            <Share2 className="h-3.5 w-3.5" /> Share
          </button>
          <button
            type="button"
            onClick={handleDownloadWiringSvg}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs hover:bg-muted/10"
          >
            <Download className="h-3.5 w-3.5" /> Wiring SVG
          </button>
          <button
            type="button"
            onClick={handleDownloadPartsCsv}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs hover:bg-muted/10"
          >
            <Download className="h-3.5 w-3.5" /> Parts CSV
          </button>
          <button
            type="button"
            onClick={() => downloadText(built.code, `${entry.id}.ino`)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs hover:bg-muted/10"
          >
            <Code2 className="h-3.5 w-3.5" /> Code
          </button>
          <button
            type="button"
            data-testid="cat-customise-studio"
            onClick={handleCustomizeInStudio}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-fg hover:opacity-90"
          >
            <Sparkles className="h-3.5 w-3.5" /> Customise in Studio
          </button>
        </div>
      </div>

      {/* Zero-AI Colour & Size Controls */}
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-surface px-4 py-3 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-muted">
          <SlidersHorizontal className="h-3.5 w-3.5" /> Quick customise (no AI):
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {PALETTE.map((c) => (
            <button
              key={c.token}
              type="button"
              title={c.label}
              onClick={() => setColorToken(c.token)}
              className={`h-6 w-6 rounded-full border-2 transition-transform ${
                colorToken === c.token ? "scale-110 border-primary" : "border-border"
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
        </div>
        <label className="flex items-center gap-2 ml-auto">
          <span className="text-muted">Body scale</span>
          <input
            type="range"
            min={75}
            max={135}
            value={scalePct}
            onChange={(e) => setScalePct(Number(e.target.value))}
            className="w-28"
          />
          <span className="w-10 font-mono text-[11px]">{scalePct}%</span>
        </label>
      </div>

      {/* View tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: "3d", label: "3D & Wiring" },
            { id: "drawing", label: "2D Drawing" },
            { id: "parts", label: `Parts (${built.spec.parts.length})` },
            { id: "code", label: "Starter Code" },
            { id: "steps", label: "Steps & Safety" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full border px-4 py-1.5 text-xs font-medium ${
              tab === t.id ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "3d" && (
        <Studio3DViewer
          spec={built.spec}
          catalogueByKey={{}}
          selectedPartId={selectedPartId}
          hiddenPartIds={hiddenPartIds}
          onSelectPart={setSelectedPartId}
          onToggleHidePart={(id) =>
            setHiddenPartIds((prev) => {
              const n = new Set(prev);
              if (n.has(id)) n.delete(id);
              else n.add(id);
              return n;
            })
          }
          onSetHiddenPartIds={(ids) => setHiddenPartIds(new Set(ids))}
          onShowAllHidden={() => setHiddenPartIds(new Set())}
        />
      )}

      {tab === "drawing" && (
        <StudioDrawingSheet
          spec={built.spec}
          version={1}
          selectedPartId={selectedPartId}
          onSelectPart={setSelectedPartId}
        />
      )}

      {tab === "parts" && (
        <div className="overflow-auto rounded-2xl border border-border bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-background/60 text-muted">
              <tr>
                <th className="px-4 py-2.5">Part</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Key</th>
                <th className="px-4 py-2.5">Size (≈ mm)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {built.spec.parts.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2 font-medium">{p.label}</td>
                  <td className="px-4 py-2 capitalize text-muted">{p.role}</td>
                  <td className="px-4 py-2 font-mono text-[11px] text-muted">{p.libraryKey}</td>
                  <td className="px-4 py-2 font-mono text-[11px]">{p.size[0]}×{p.size[1]}×{p.size[2]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "code" && (
        <div className="space-y-2 rounded-2xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold">Pin-synced Starter Code ({entry.controller})</span>
            <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[10px] text-amber-800 dark:text-amber-300">
              not compile-checked
            </span>
          </div>
          <pre className="max-h-[480px] overflow-auto rounded-xl border border-border bg-background p-4 font-mono text-[11px] leading-relaxed">
            {built.code}
          </pre>
        </div>
      )}

      {tab === "steps" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-border bg-surface p-5 text-xs">
            <h2 className="font-heading text-base font-bold">Assembly steps</h2>
            <ol className="list-decimal space-y-2 pl-5 text-muted">
              {entry.assemblySteps.map((st) => (
                <li key={st} className="text-foreground/90">{st}</li>
              ))}
            </ol>
            <h3 className="pt-2 font-semibold">What it teaches</h3>
            <div className="flex flex-wrap gap-1.5">
              {entry.teaches.map((t) => (
                <span key={t} className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px]">{t}</span>
              ))}
            </div>
          </div>
          <div className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 text-xs">
            <h2 className="font-heading text-base font-bold text-amber-200">Safety notes</h2>
            <ul className="list-disc space-y-2 pl-5 text-amber-100/90">
              {[...entry.safetyNotes, ...built.netlist.safetyNotes].map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
