"use client";

import { useState, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShoppingCart,
  Cpu,
  FileDown,
  Upload,
  Trash2,
  Plus,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  Sparkles,
  Download,
} from "lucide-react";
import type { Product, Project } from "@/types/domain";
import { formatINR } from "@/lib/utils/format";
import { evaluateCompatibility } from "@/lib/compat/engine";
import { useCartStore } from "@/stores/cart-store";
import { usePartsListStore } from "@/stores/parts-list-store";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AssistantPanel } from "@/components/ai/assistant-panel";
import { toast } from "@/components/ui/toast";
import type { ProjectStage } from "@/lib/workspace/stages";
import type { ProjectVersionSnapshot } from "@/lib/workspace/versions";
import type {
  DesignCheckBomPart,
  DesignCheckConnection,
  PartPinProfile,
} from "@/lib/workspace/rules";
import { DesignChecksPanel } from "./design-checks-panel";
import { WiringDiagramPanel } from "./wiring-diagram-panel";
import { CodeStudioPanel } from "./code-studio-panel";
import {
  DebugAssistantPanel,
  TestPlanPanel,
  type ProjectTestRow,
} from "./debug-and-test-panels";

const SimulatorPanel = dynamic(
  () => import("./simulator-panel").then((m) => m.SimulatorPanel),
  { ssr: false, loading: () => <div className="h-96 ws-panel animate-pulse" /> }
);

const Studio3DPanel = dynamic(
  () => import("./studio3d-panel").then((m) => m.Studio3DPanel),
  { ssr: false, loading: () => <div className="h-96 ws-panel animate-pulse" /> }
);
import {
  LessonsPanel,
  LifecycleStagesPanel,
  RequirementsRisksPanel,
  VersionsPanel,
  type LessonRow,
  type RequirementRow,
  type RiskRow,
} from "./lifecycle-panels";

interface ProjectItemRow {
  id: string;
  product_id: string;
  quantity: number;
  notes: string | null;
  products: Product;
}

interface ProjectNoteRow {
  id: string;
  type: "note" | "wiring" | "code" | "troubleshooting" | "ai_summary";
  title: string;
  content: string;
  version: number;
  created_at: string;
}

interface ProjectFileRow {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

type TabKey =
  | "overview"
  | "lifecycle"
  | "requirements"
  | "components"
  | "design_checks"
  | "wiring"
  | "code"
  | "simulator"
  | "studio3d"
  | "debug"
  | "tests"
  | "compatibility"
  | "versions"
  | "lessons"
  | "notes"
  | "files"
  | "ai";

export function ProjectWorkspaceClient({
  initialProject,
  initialItems,
  initialNotes,
  initialFiles,
  initialStages = [],
  initialRequirements = [],
  initialRisks = [],
  initialLessons = [],
  initialVersions = [],
  initialConnections = [],
  initialTests = [],
  pinProfiles = [],
  initialTab,
  allProducts,
}: {
  initialProject: Project;
  initialItems: ProjectItemRow[];
  initialNotes: ProjectNoteRow[];
  initialFiles: ProjectFileRow[];
  initialStages?: ProjectStage[];
  initialRequirements?: RequirementRow[];
  initialRisks?: RiskRow[];
  initialLessons?: LessonRow[];
  initialVersions?: ProjectVersionSnapshot[];
  initialConnections?: DesignCheckConnection[];
  initialTests?: ProjectTestRow[];
  pinProfiles?: PartPinProfile[];
  initialTab?: string;
  allProducts: Product[];
}) {
  const router = useRouter();
  const isShopLive = useIsShopLive();
  const addPartsItem = usePartsListStore((s) => s.addItem);
  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  const validTabs: TabKey[] = [
    "overview",
    "lifecycle",
    "requirements",
    "components",
    "design_checks",
    "wiring",
    "code",
    "simulator",
    "studio3d",
    "debug",
    "tests",
    "compatibility",
    "versions",
    "lessons",
    "notes",
    "files",
    "ai",
  ];
  const resolvedTab: TabKey = validTabs.includes(initialTab as TabKey)
    ? (initialTab as TabKey)
    : "overview";

  const [tab, setTab] = useState<TabKey>(resolvedTab);
  const [project, setProject] = useState(initialProject);
  const [items, setItems] = useState(initialItems);
  const [notes, setNotes] = useState(initialNotes);
  const [files, setFiles] = useState(initialFiles);
  const [stages, setStages] = useState<ProjectStage[]>(initialStages);
  const [requirements, setRequirements] = useState<RequirementRow[]>(initialRequirements);
  const [risks, setRisks] = useState<RiskRow[]>(initialRisks);
  const [lessons, setLessons] = useState<LessonRow[]>(initialLessons);
  const [versions, setVersions] = useState<ProjectVersionSnapshot[]>(initialVersions);
  const [connections, setConnections] = useState<DesignCheckConnection[]>(initialConnections);
  const [tests, setTests] = useState<ProjectTestRow[]>(initialTests);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const pinBySku = useMemo(
    () => new Map<string, PartPinProfile>(pinProfiles.map((p) => [p.sku, p])),
    [pinProfiles]
  );

  const designCheckBomParts: DesignCheckBomPart[] = useMemo(
    () =>
      items.map((i) => ({
        id: i.products.id,
        sku: i.products.sku || null,
        name: i.products.name,
        qty: i.quantity,
        pinData: pinBySku.get(i.products.sku) ?? null,
      })),
    [items, pinBySku]
  );

  const shortageItems = useMemo(
    () =>
      items.filter(
        (i) => i.products.availability !== "in_stock" || i.products.stock_qty < i.quantity
      ),
    [items]
  );
  const [savingStatus, setSavingStatus] = useState<string>("Saved");

  const [pickerProductId, setPickerProductId] = useState("");
  const [noteType, setNoteType] = useState<ProjectNoteRow["type"]>("wiring");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [uploading, setUploading] = useState(false);

  const totalCostPaise = items.reduce(
    (sum, i) => sum + i.products.price_paise * i.quantity,
    0
  );

  const checklist = project.checklist ?? [];
  const doneCount = checklist.filter((c) => c.done).length;
  const progressPct = checklist.length > 0 ? Math.round((doneCount / checklist.length) * 100) : 0;

  const compatReport = useMemo(() => {
    return evaluateCompatibility(
      items.map((i) => ({
        id: i.products.id,
        slug: i.products.slug,
        name: i.products.name,
        quantity: i.quantity,
        electrical: i.products.product_electrical ?? null,
      }))
    );
  }, [items]);

  const updateProjectField = async (patch: Partial<Project>) => {
    setSavingStatus("Saving...");
    setProject((prev) => ({ ...prev, ...patch }));
    const res = await fetch(`/api/workspace/projects/${project.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    setSavingStatus(res.ok ? "Saved" : "Error saving");
  };

  const handleToggleChecklist = (id: string) => {
    const next = checklist.map((c) => (c.id === id ? { ...c, done: !c.done } : c));
    updateProjectField({ checklist: next });
  };

  const handleAddComponent = async () => {
    if (!pickerProductId) return;
    const res = await fetch("/api/workspace/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: project.id, productId: pickerProductId, quantity: 1 }),
    });
    const data = await res.json();
    if (res.ok && data.item) {
      setItems((prev) => {
        const exists = prev.some((x) => x.id === data.item.id);
        return exists ? prev.map((x) => (x.id === data.item.id ? data.item : x)) : [...prev, data.item];
      });
      setPickerProductId("");
      toast("Component added to BOM", { type: "success" });
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    const res = await fetch(
      `/api/workspace/items?projectId=${encodeURIComponent(project.id)}&itemId=${encodeURIComponent(itemId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setItems((prev) => prev.filter((i) => i.id !== itemId));
    }
  };

  const handleAddAllToCart = () => {
    if (!isShopLive) {
      for (const item of items) {
        addPartsItem({
          productId: item.products.id,
          slug: item.products.slug,
          name: item.products.name,
          sku: item.products.sku,
          imageUrl: item.products.product_images?.[0]?.url ?? null,
          specSummary: item.products.short_description || null,
          quantity: item.quantity,
        });
      }
      toast(`Added ${items.length} BOM item(s) to your parts list`, { type: "success" });
      return;
    }
    let count = 0;
    for (const item of items) {
      if (item.products.stock_qty <= 0) continue;
      addItem(
        {
          productId: item.products.id,
          slug: item.products.slug,
          name: item.products.name,
          sku: item.products.sku,
          pricePaise: item.products.price_paise,
          mrpPaise: item.products.mrp_paise,
          gstRate: Number(item.products.gst_rate),
          imageUrl: item.products.product_images?.[0]?.url ?? null,
          stockQty: item.products.stock_qty,
        },
        item.quantity
      );
      count++;
    }
    toast(`Added ${count} BOM items to cart`, { type: "success" });
    setDrawerOpen(true);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/workspace/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: project.id,
        type: noteType,
        title: noteTitle,
        content: noteContent,
      }),
    });
    const data = await res.json();
    if (res.ok && data.note) {
      setNotes((prev) => [data.note, ...prev]);
      setNoteTitle("");
      setNoteContent("");
      toast("Note saved", { type: "success" });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("projectId", project.id);
      fd.append("file", file);
      const res = await fetch("/api/workspace/files", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setFiles((prev) => [data.file, ...prev]);
      toast("File uploaded to private bucket", { type: "success" });
    } catch (err) {
      toast("Upload failed", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadFile = async (fileId: string) => {
    const res = await fetch(`/api/workspace/files?fileId=${encodeURIComponent(fileId)}`);
    const data = await res.json();
    if (res.ok && data.url) {
      window.open(data.url, "_blank", "noopener,noreferrer");
    } else {
      toast("Could not get download URL", { type: "error" });
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    const res = await fetch(`/api/workspace/files?fileId=${encodeURIComponent(fileId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setFiles((prev) => prev.filter((f) => f.id !== fileId));
    }
  };

  const exportCsv = () => {
    const rows = [
      ["SKU", "Name", "Quantity", "Unit Price (INR)", "Line Total (INR)"],
      ...items.map((i) => [
        i.products.sku,
        `"${i.products.name.replace(/"/g, '""')}"`,
        String(i.quantity),
        (i.products.price_paise / 100).toFixed(2),
        ((i.products.price_paise * i.quantity) / 100).toFixed(2),
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/\s+/g, "-")}-bom.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportMarkdown = () => {
    const md = [
      `# ${project.name}`,
      `Status: ${project.status} | Progress: ${progressPct}%`,
      "",
      project.description ?? "",
      "",
      "## Bill of Materials",
      ...items.map(
        (i) => `- ${i.quantity}x **${i.products.name}** (${i.products.sku}) — ${formatINR(i.products.price_paise * i.quantity)}`
      ),
      `Total: ${formatINR(totalCostPaise)}`,
      "",
      "## Notes, Wiring & Code",
      ...notes.map((n) => `### [${n.type.toUpperCase()}] ${n.title}\n\n${n.content}\n`),
    ].join("\n");

    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/\s+/g, "-")}-docs.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteProject = async () => {
    const res = await fetch(`/api/workspace/projects/${project.id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Project deleted", { type: "info" });
      router.push("/workspace");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/workspace" className="text-xs text-primary hover:underline">
            &larr; All Projects
          </Link>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="font-heading text-3xl font-bold">{project.name}</h1>
            <span className="text-xs text-muted font-mono">{savingStatus}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <FileDown className="h-4 w-4" />
            Export BOM CSV
          </Button>
          <Button variant="outline" size="sm" onClick={exportMarkdown}>
            <FileDown className="h-4 w-4" />
            Export Markdown
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={exportingPdf}
            data-testid="ws-export-full-pdf"
            onClick={async () => {
              setExportingPdf(true);
              try {
                const res = await fetch(`/api/workspace/projects/${project.id}/export-pdf`, {
                  method: "POST",
                });
                if (!res.ok) return;
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `${project.name.toLowerCase().replace(/\s+/g, "-")}-guide.pdf`;
                a.click();
                URL.revokeObjectURL(url);
              } finally {
                setExportingPdf(false);
              }
            }}
          >
            <FileDown className="h-4 w-4" />
            {exportingPdf ? "Exporting PDF..." : "Export PDF Guide"}
          </Button>
          <Button
            variant="danger"
            size="sm"
            data-testid="ws-project-delete-trigger"
            onClick={() => setConfirmDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
        </div>
      </div>

      {/* Click-opened Delete Confirmation Dialog */}
      {confirmDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ws-delete-dialog-title"
          data-testid="ws-delete-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <div className="ws-panel max-w-sm w-full p-5 space-y-4">
            <h2 id="ws-delete-dialog-title" className="ws-display text-base font-bold text-[var(--ws-danger)]">
              Delete Project?
            </h2>
            <p className="text-xs text-[var(--ws-text)]">
              This will permanently remove <strong>{project.name}</strong>. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                data-testid="ws-delete-cancel"
                onClick={() => setConfirmDeleteOpen(false)}
                className="ws-btn ws-btn--ghost text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="ws-delete-confirm"
                onClick={handleDeleteProject}
                className="ws-btn bg-[var(--ws-danger)] border-[var(--ws-danger)] text-xs"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--ws-line)] pb-3">
        {(
          [
            { key: "overview", label: "Overview" },
            { key: "lifecycle", label: `Lifecycle (${stages.filter((s) => s.status === "done" || s.status === "skipped").length}/${stages.length})` },
            { key: "requirements", label: `Requirements & Risks (${requirements.length + risks.length})` },
            { key: "components", label: `BOM & Parts (${items.length})` },
            { key: "design_checks", label: "Design Checks" },
            { key: "wiring", label: `Wiring Diagram (${connections.length})` },
            { key: "code", label: "Code Studio" },
            { key: "simulator", label: "Simulator" },
            { key: "studio3d", label: "3D Studio" },
            { key: "debug", label: "Debug" },
            { key: "tests", label: `Tests (${tests.length})` },
            { key: "compatibility", label: "Compatibility" },
            { key: "versions", label: `Versions (${versions.length})` },
            { key: "lessons", label: `Lessons (${lessons.length})` },
            { key: "notes", label: `Wiring, Code & Notes (${notes.length})` },
            { key: "files", label: `Files (${files.length})` },
            { key: "ai", label: "Project AI Chat" },
          ] as { key: TabKey; label: string }[]
        ).map((t) => (
          <Button
            key={t.key}
            type="button"
            size="sm"
            data-testid={`ws-tab-${t.key}`}
            variant={tab === t.key ? "primary" : "ghost"}
            onClick={() => setTab(t.key)}
          >
            {t.key === "ai" && <Sparkles className="h-3.5 w-3.5" />}
            {t.label}
          </Button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Project Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted">Status</label>
                <select
                  value={project.status}
                  onChange={(e) =>
                    updateProjectField({ status: e.target.value as Project["status"] })
                  }
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-bg px-3 text-sm"
                >
                  <option value="idea">Idea</option>
                  <option value="planning">Planning</option>
                  <option value="building">Building</option>
                  <option value="testing">Testing</option>
                  <option value="done">Done</option>
                </select>
              </div>
              <div className="flex justify-between text-sm border-t border-border pt-3">
                <span className="text-muted">Estimated BOM Cost</span>
                <span className="font-heading font-bold">{formatINR(totalCostPaise)}</span>
              </div>
              {project.budget_paise != null && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted">Target Budget</span>
                  <span className="font-mono">
                    {formatINR(project.budget_paise)}
                    {totalCostPaise > project.budget_paise && (
                      <span
                        data-testid="ws-over-budget"
                        className="ml-2 text-xs text-[var(--ws-danger)] font-semibold"
                      >
                        Over budget
                      </span>
                    )}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Build Progress ({progressPct}%)</CardTitle>
              <Badge variant="primary">
                {doneCount}/{checklist.length}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {checklist.map((item) => (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-bg px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => handleToggleChecklist(item.id)}
                  />
                  <span className={item.done ? "line-through text-muted" : ""}>{item.label}</span>
                </label>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "lifecycle" && (
        <LifecycleStagesPanel
          projectId={project.id}
          stages={stages}
          onStagesChange={setStages}
          onSavingStatus={setSavingStatus}
        />
      )}

      {tab === "requirements" && (
        <RequirementsRisksPanel
          projectId={project.id}
          requirements={requirements}
          risks={risks}
          onRequirementsChange={setRequirements}
          onRisksChange={setRisks}
        />
      )}

      {tab === "versions" && (
        <VersionsPanel
          projectId={project.id}
          versions={versions}
          currentBom={items.map((i) => ({
            key: i.products.id,
            name: i.products.name,
            qty: i.quantity,
          }))}
          onVersionsChange={setVersions}
        />
      )}

      {tab === "lessons" && (
        <LessonsPanel
          projectId={project.id}
          lessons={lessons}
          onLessonsChange={setLessons}
        />
      )}

      {tab === "design_checks" && (
        <DesignChecksPanel
          projectId={project.id}
          bomParts={designCheckBomParts}
          connections={connections}
          onConnectionsChange={setConnections}
        />
      )}

      {tab === "wiring" && (
        <WiringDiagramPanel
          projectId={project.id}
          projectName={project.name}
          bomParts={designCheckBomParts}
          connections={connections}
        />
      )}

      {tab === "code" && (
        <CodeStudioPanel projectName={project.name} connections={connections} />
      )}

      {tab === "simulator" && (
        <SimulatorPanel bomParts={designCheckBomParts} connections={connections} />
      )}

      {tab === "studio3d" && <Studio3DPanel projectName={project.name} />}

      {tab === "debug" && (
        <DebugAssistantPanel
          projectId={project.id}
          bomParts={designCheckBomParts}
          connections={connections}
        />
      )}

      {tab === "tests" && (
        <TestPlanPanel projectId={project.id} tests={tests} onTestsChange={setTests} />
      )}

      {tab === "components" && (
        <Card>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-4">
            <CardTitle>
              {isShopLive
                ? `Bill of Materials — ${formatINR(totalCostPaise)}`
                : `Bill of Materials (${items.length} items)`}
            </CardTitle>
            <Button size="sm" onClick={handleAddAllToCart} disabled={items.length === 0}>
              <ShoppingCart className="h-4 w-4" />
              {isShopLive ? "Add All to Cart" : "Add all to my parts list"}
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <select
                value={pickerProductId}
                onChange={(e) => setPickerProductId(e.target.value)}
                className="h-10 flex-1 rounded-xl border border-border bg-bg px-3 text-sm"
              >
                <option value="">Add component from catalogue...</option>
                {allProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isShopLive ? `${p.name} (${formatINR(p.price_paise)})` : p.name}
                  </option>
                ))}
              </select>
              <Button type="button" onClick={handleAddComponent} disabled={!pickerProductId}>
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </div>

            {items.length === 0 ? (
              <p className="text-sm text-muted py-4">No components added yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <Link
                        href={`/products/${item.products.slug}`}
                        className="font-medium hover:text-primary"
                      >
                        {item.products.name}
                      </Link>
                      <p className="text-xs text-muted font-mono">
                        {item.products.sku || "No SKU"} &times; {item.quantity} ·{" "}
                        {isShopLive
                          ? !item.products.sku
                            ? "Not sold by us"
                            : item.products.availability === "in_stock"
                              ? "In stock"
                              : item.products.availability === "coming_soon"
                                ? "Coming soon"
                                : "Out of stock"
                          : "Coming soon"}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold">
                        {isShopLive
                          ? item.products.sku
                            ? formatINR(item.products.price_paise * item.quantity)
                            : "—"
                          : "Coming soon"}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        className="text-muted hover:text-danger"
                        aria-label="Remove component"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {shortageItems.length > 0 && (
              <div
                data-testid="ws-bom-shortages"
                className="border-t border-[var(--ws-line)] pt-4 space-y-2"
              >
                <h4 className="ws-display text-xs font-bold text-[var(--ws-warn)]">
                  Shortage List & In-Stock Alternatives ({shortageItems.length})
                </h4>
                <ul className="space-y-2 text-xs">
                  {shortageItems.map((s) => {
                    const alts = allProducts
                      .filter(
                        (p) =>
                          p.id !== s.products.id &&
                          p.category_id === s.products.category_id &&
                          (p.availability === "in_stock" || p.stock_qty > 0)
                      )
                      .slice(0, 2);
                    return (
                      <li key={`short-${s.id}`} className="border border-white/10 bg-black/25 p-2.5">
                        <span className="font-medium text-[var(--ws-text)]">
                          {s.products.name}
                        </span>{" "}
                        <span className="ws-mono text-[10px] text-[var(--ws-warn)]">
                          (need {s.quantity}, available {s.products.stock_qty})
                        </span>
                        {alts.length > 0 && (
                          <p className="text-[11px] text-[var(--ws-muted)] mt-1">
                            Alternatives:{" "}
                            {alts.map((a, idx) => (
                              <span key={a.id}>
                                {idx > 0 ? ", " : ""}
                                <Link
                                  href={`/products/${a.slug}`}
                                  className="text-[var(--ws-gold)] hover:underline"
                                >
                                  {a.name} ({formatINR(a.price_paise)})
                                </Link>
                              </span>
                            ))}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "compatibility" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Cpu className="h-5 w-5 text-primary" />
              Project Compatibility Report
            </CardTitle>
            <Badge
              variant={
                compatReport.overallVerdict === "verified"
                  ? "success"
                  : compatReport.overallVerdict === "incompatible"
                    ? "danger"
                    : "warning"
              }
            >
              {compatReport.overallVerdict.replace("_", " ").toUpperCase()}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted">{compatReport.summary}</p>
            {compatReport.checks.map((chk) => (
              <div key={chk.id} className="rounded-xl border border-border bg-bg p-3 text-xs space-y-1">
                <div className="flex items-center gap-2 font-semibold">
                  {chk.verdict === "verified" && <CheckCircle2 className="h-4 w-4 text-success" />}
                  {chk.verdict === "possible" && <AlertTriangle className="h-4 w-4 text-warning" />}
                  {chk.verdict === "needs_checking" && <HelpCircle className="h-4 w-4 text-muted" />}
                  {chk.verdict === "incompatible" && <XCircle className="h-4 w-4 text-danger" />}
                  <span>{chk.title}</span>
                </div>
                <p className="text-muted">{chk.reason}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === "notes" && (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <Card className="h-fit">
            <CardHeader>
              <CardTitle className="text-base">Add Wiring / Code / Note</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveNote} className="space-y-3">
                <select
                  value={noteType}
                  onChange={(e) => setNoteType(e.target.value as ProjectNoteRow["type"])}
                  className="h-10 w-full rounded-xl border border-border bg-bg px-3 text-sm"
                >
                  <option value="wiring">Wiring Pinout</option>
                  <option value="code">Firmware / Code</option>
                  <option value="note">Build Note</option>
                  <option value="troubleshooting">Troubleshooting Log</option>
                </select>
                <Input
                  placeholder="Title"
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                />
                <Textarea
                  placeholder="Paste pin connections, Arduino/ESP32 code, or debug observations..."
                  required
                  rows={7}
                  className="font-mono text-xs"
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                />
                <Button type="submit" className="w-full">
                  Save Entry
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-3">
            {notes.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-muted">
                No notes yet. Add wiring tables, code snippets, or save an AI response here.
              </div>
            ) : (
              notes.map((n) => (
                <Card key={n.id}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="default" className="uppercase">
                        {n.type.replace("_", " ")}
                      </Badge>
                      <span className="text-xs text-muted">
                        {new Date(n.created_at).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                    <CardTitle className="text-base mt-1">{n.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <pre className="whitespace-pre-wrap rounded-xl border border-border bg-bg p-3 font-mono text-xs overflow-x-auto">
                      {n.content}
                    </pre>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "files" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Private Project Files (Owner-Only Storage)</CardTitle>
            <label className="cursor-pointer">
              <span className="inline-flex items-center gap-2 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-fg">
                <Upload className="h-3.5 w-3.5" />
                {uploading ? "Uploading..." : "Upload File"}
              </span>
              <input
                type="file"
                className="hidden"
                onChange={handleFileUpload}
                disabled={uploading}
              />
            </label>
          </CardHeader>
          <CardContent className="space-y-2">
            {files.length === 0 ? (
              <p className="text-sm text-muted">
                Upload schematics, Gerber zips, PDFs, or CSVs (max 10 MB, private to your account).
              </p>
            ) : (
              files.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium">{f.file_name}</p>
                    <p className="text-xs text-muted font-mono">
                      {(f.size_bytes / 1024).toFixed(1)} KB &bull; {f.mime_type}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownloadFile(f.id)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => handleDeleteFile(f.id)}
                      aria-label="Delete file"
                    >
                      <Trash2 className="h-4 w-4 text-danger" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === "ai" && <AssistantPanel projectId={project.id} />}
    </div>
  );
}
