"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Cpu,
  ShoppingCart,
  Save,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  Search,
  Trash2,
  Scale,
} from "lucide-react";
import type { Product } from "@/types/domain";
import { evaluateCompatibility } from "@/lib/compat/engine";
import { formatINR } from "@/lib/utils/format";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { getCachedSearchState } from "@/lib/search/client-cache";
import { matchesTypoTolerantText } from "@/lib/search/typo";
import { useCartStore } from "@/stores/cart-store";
import { usePartsListStore } from "@/stores/parts-list-store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

interface KitSlotDef {
  id: string;
  label: string;
  required: boolean;
  categories: string[];
  roles?: string[];
  defaultQty: number;
}

const TEMPLATES: Record<string, { label: string; slots: KitSlotDef[] }> = {
  robot: {
    label: "Robot Car / Rover",
    slots: [
      { id: "brain", label: "Brain / Microcontroller", required: true, categories: ["microcontrollers"], roles: ["mcu"], defaultQty: 1 },
      { id: "driver", label: "Motor Driver", required: true, categories: ["motor-drivers"], roles: ["motor_driver"], defaultQty: 1 },
      { id: "motion", label: "Motors / Servos", required: true, categories: ["motors", "robotics-mechanical"], roles: ["motor", "actuator"], defaultQty: 2 },
      { id: "sensing", label: "Sensors", required: false, categories: ["sensors"], roles: ["sensor"], defaultQty: 1 },
      { id: "power", label: "Battery & Power", required: true, categories: ["batteries-power"], roles: ["battery", "power_supply"], defaultQty: 1 },
      { id: "comm", label: "Communication", required: false, categories: ["communication"], roles: ["comm"], defaultQty: 1 },
      { id: "frame", label: "Chassis, Wires & Prototyping", required: false, categories: ["robotics-mechanical", "wires-connectors", "pcb-prototyping"], defaultQty: 1 },
    ],
  },
  drone: {
    label: "Quadcopter / Drone",
    slots: [
      { id: "frame", label: "Frame & Propellers", required: true, categories: ["drone-parts"], defaultQty: 1 },
      { id: "motion", label: "Brushless Motors (x4)", required: true, categories: ["drone-parts", "motors"], defaultQty: 4 },
      { id: "driver", label: "ESCs (x4)", required: true, categories: ["motor-drivers"], roles: ["motor_driver"], defaultQty: 4 },
      { id: "brain", label: "Controller / IMU", required: true, categories: ["microcontrollers", "sensors"], defaultQty: 1 },
      { id: "power", label: "LiPo Battery & Connectors", required: true, categories: ["batteries-power", "wires-connectors"], defaultQty: 1 },
    ],
  },
  iot: {
    label: "IoT & Smart Home",
    slots: [
      { id: "brain", label: "Wi-Fi / BLE Microcontroller", required: true, categories: ["microcontrollers"], roles: ["mcu"], defaultQty: 1 },
      { id: "sensing", label: "Sensors", required: true, categories: ["sensors"], roles: ["sensor"], defaultQty: 1 },
      { id: "power", label: "Power / Charger", required: false, categories: ["batteries-power"], defaultQty: 1 },
      { id: "proto", label: "Breadboard, Level Shifter & Wires", required: false, categories: ["pcb-prototyping", "wires-connectors"], defaultQty: 1 },
    ],
  },
};

export function BuildOwnKitClient({ products }: { products: Product[] }) {
  const [kitName, setKitName] = useState("My Custom Prototype Kit");
  const [projectType, setProjectType] = useState<"robot" | "drone" | "iot">("robot");
  const [sizeClass, setSizeClass] = useState<"micro" | "small" | "medium" | "large">("small");
  const [slotSelections, setSlotSelections] = useState<
    Record<string, { product: Product; quantity: number }>
  >({});
  const [activeSlotId, setActiveSlotId] = useState<string>("brain");
  const [slotSearch, setSlotSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const isShopLive = useIsShopLive();
  const addPartsItem = usePartsListStore((s) => s.addItem);
  const addKit = useCartStore((s) => s.addKit);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  const template = TEMPLATES[projectType]!;
  const selectedEntries = Object.entries(slotSelections);

  const compatReport = useMemo(
    () =>
      evaluateCompatibility(
        selectedEntries.map(([, { product, quantity }]) => ({
          id: product.id,
          slug: product.slug,
          name: product.name,
          quantity,
          electrical: product.product_electrical ?? null,
        }))
      ),
    [selectedEntries]
  );

  const totalPaise = selectedEntries.reduce(
    (sum, [, { product, quantity }]) => sum + product.price_paise * quantity,
    0
  );
  const totalWeightG = selectedEntries.reduce(
    (sum, [, { product, quantity }]) => sum + (product.attributes?.weight_g ?? 0) * quantity,
    0
  );

  const activeSlot = template.slots.find((s) => s.id === activeSlotId) ?? template.slots[0]!;

  // Candidates for activeSlot that are compatible with already-selected items
  const slotCandidates = useMemo(() => {
    const q = slotSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.is_active || p.stock_qty <= 0) return false;
      const catSlug = p.categories?.slug ?? p.category_id ?? "";
      const role = p.product_electrical?.component_role ?? "";
      const matchesCat = activeSlot.categories.includes(catSlug);
      const matchesRole = activeSlot.roles ? activeSlot.roles.includes(role) : false;
      if (!matchesCat && !matchesRole) return false;

      const vocab = getCachedSearchState()?.vocabulary;
      if (
        q &&
        !matchesTypoTolerantText(
          `${p.name} ${p.brand} ${p.sku} ${(p.tags ?? []).join(" ")}`,
          q,
          vocab
        )
      ) {
        return false;
      }

      // Check compatibility if added alongside other chosen slots
      const otherEntries = selectedEntries
        .filter(([sid]) => sid !== activeSlot.id)
        .map(([, { product, quantity }]) => ({
          id: product.id,
          slug: product.slug,
          name: product.name,
          quantity,
          electrical: product.product_electrical ?? null,
        }));

      if (otherEntries.length === 0) return true;

      const testReport = evaluateCompatibility([
        ...otherEntries,
        {
          id: p.id,
          slug: p.slug,
          name: p.name,
          quantity: activeSlot.defaultQty,
          electrical: p.product_electrical ?? null,
        },
      ]);
      return testReport.overallVerdict !== "incompatible";
    });
  }, [products, activeSlot, slotSearch, selectedEntries]);

  const missingRequiredSlots = template.slots.filter(
    (s) => s.required && !slotSelections[s.id]
  );

  const handleAddAllToCart = () => {
    if (!isShopLive) {
      for (const [, e] of selectedEntries) {
        addPartsItem({
          productId: e.product.id,
          slug: e.product.slug,
          name: e.product.name,
          sku: e.product.sku,
          imageUrl: e.product.product_images?.[0]?.url ?? null,
          specSummary: e.product.short_description || null,
          quantity: e.quantity,
        });
      }
      toast(`Added ${selectedEntries.length} part(s) to your parts list`, { type: "success" });
      return;
    }
    if (selectedEntries.length === 0) {
      toast("Pick at least one component first", { type: "warning" });
      return;
    }
    const customId = `custom-${projectType}-${Date.now().toString(36)}`;
    addKit({
      kitId: customId,
      kitName: kitName.trim() || "Custom Kit",
      discountPercent: 0,
      requiredProductIds: selectedEntries.map(([, e]) => e.product.id),
      items: selectedEntries.map(([, { product, quantity }]) => ({
        productId: product.id,
        slug: product.slug,
        name: product.name,
        sku: product.sku,
        pricePaise: product.price_paise,
        mrpPaise: product.mrp_paise,
        gstRate: Number(product.gst_rate ?? 18),
        imageUrl: product.product_images?.[0]?.url ?? null,
        stockQty: product.stock_qty,
        quantity,
        kitIsRequired: true,
      })),
    });
    toast(`Added ${selectedEntries.length} parts as "${kitName}"`, { type: "success" });
    setDrawerOpen(true);
  };

  const handleSaveCustomKit = async () => {
    if (selectedEntries.length === 0) {
      toast("Add parts before saving", { type: "warning" });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: kitName.trim() || "Custom Kit",
        projectType,
        sizeClass,
        items: selectedEntries.map(([slotId, { product, quantity }]) => ({
          slotId,
          productId: product.id,
          quantity,
        })),
      };
      const res = await fetch("/api/kits/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        // Save locally for guests
        localStorage.setItem("iyou-guest-custom-kit", JSON.stringify(payload));
        toast("Saved locally (sign in to sync across devices)", { type: "info" });
        return;
      }
      if (!res.ok) throw new Error("Failed to save");
      toast("Custom kit saved to your account!", { type: "success" });
    } catch {
      toast("Could not save custom kit", { type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const verdictBadge = {
    verified: { label: "Verified Compatible", variant: "success" as const, Icon: CheckCircle2 },
    possible: { label: "Possible (Check Notes)", variant: "warning" as const, Icon: AlertTriangle },
    needs_checking: { label: "Needs Checking", variant: "muted" as const, Icon: HelpCircle },
    incompatible: { label: "Incompatible", variant: "danger" as const, Icon: XCircle },
  }[compatReport.overallVerdict];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-bold">Build Your Own Kit</h1>
          <p className="mt-1 text-sm text-muted">
            Fill guided slots with compatibility-checked parts. Incompatible combinations are filtered out automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={kitName}
            onChange={(e) => setKitName(e.target.value)}
            aria-label="Custom kit name"
            className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-text"
          />
          <select
            aria-label="Project type"
            value={projectType}
            onChange={(e) => {
              const next = e.target.value as "robot" | "drone" | "iot";
              setProjectType(next);
              setSlotSelections({});
              setActiveSlotId(TEMPLATES[next]!.slots[0]!.id);
            }}
            className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-text"
          >
            <option value="robot">Robot Car / Rover</option>
            <option value="drone">Quadcopter / Drone</option>
            <option value="iot">IoT &amp; Smart Home</option>
          </select>
          <select
            aria-label="Size class"
            value={sizeClass}
            onChange={(e) =>
              setSizeClass(e.target.value as "micro" | "small" | "medium" | "large")
            }
            className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-text capitalize"
          >
            <option value="micro">Micro</option>
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </div>
      </div>

      {/* Summary & Compatibility Strip */}
      <div className="rounded-2xl border border-border bg-surface p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <div>
            <span className="text-xs text-muted block">
              {isShopLive ? "Running Total" : "Pricing"}
            </span>
            <span className="font-heading text-xl font-bold text-primary">
              {isShopLive ? formatINR(totalPaise) : "Coming soon"}
            </span>
          </div>
          {totalWeightG > 0 && (
            <div>
              <span className="text-xs text-muted block">Total Weight</span>
              <span className="font-mono text-sm font-semibold inline-flex items-center gap-1">
                <Scale className="h-3.5 w-3.5 text-muted" />
                {totalWeightG}g
              </span>
            </div>
          )}
          <Badge variant={verdictBadge.variant}>
            <verdictBadge.Icon className="h-3.5 w-3.5" />
            {verdictBadge.label}
          </Badge>
          {missingRequiredSlots.length > 0 && (
            <span className="text-xs text-warning">
              Missing required: {missingRequiredSlots.map((s) => s.label).join(", ")}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleSaveCustomKit} disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Custom Kit"}
          </Button>
          <Button onClick={handleAddAllToCart}>
            <ShoppingCart className="h-4 w-4" />
            {isShopLive
              ? `Add All to Cart (${selectedEntries.length})`
              : `Add all to my parts list (${selectedEntries.length})`}
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        {/* Left: Guided Slots */}
        <div className="space-y-2.5">
          {template.slots.map((slot) => {
            const chosen = slotSelections[slot.id];
            const isActive = activeSlot.id === slot.id;
            return (
              <div
                key={slot.id}
                onClick={() => setActiveSlotId(slot.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setActiveSlotId(slot.id);
                }}
                className={`rounded-2xl border p-3.5 cursor-pointer transition-colors ${
                  isActive
                    ? "border-primary bg-primary/10"
                    : "border-border bg-surface hover:border-primary/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-heading text-sm font-semibold text-text">
                    {slot.label}
                  </span>
                  <Badge variant={slot.required ? "primary" : "muted"} className="text-[10px]">
                    {slot.required ? "Required" : "Optional"}
                  </Badge>
                </div>

                {chosen ? (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-bg p-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-text">{chosen.product.name}</p>
                      <p className="text-muted font-mono">
                        Qty {chosen.quantity} &bull;{" "}
                        {isShopLive
                          ? formatINR(chosen.product.price_paise * chosen.quantity)
                          : "Coming soon"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSlotSelections((prev) => {
                          const next = { ...prev };
                          delete next[slot.id];
                          return next;
                        });
                      }}
                      aria-label={`Clear ${slot.label}`}
                      className="text-muted hover:text-danger p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-muted">Click to choose a compatible part &rarr;</p>
                )}
              </div>
            );
          })}
        </div>

        {/* Right: Compatible Parts Picker for Active Slot */}
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg">Choose {activeSlot.label}</CardTitle>
              <p className="text-xs text-muted mt-0.5">
                {isShopLive
                  ? `Showing ${slotCandidates.length} compatible in-stock parts`
                  : `Showing ${slotCandidates.length} compatible parts`}
              </p>
            </div>
            <Link
              href={`/assistant?q=${encodeURIComponent(
                `Suggest the best ${activeSlot.label} for a ${sizeClass} ${projectType} project`
              )}`}
            >
              <Button size="sm" variant="ai">
                <Sparkles className="h-3.5 w-3.5" />
                Ask AI for this slot
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
              <input
                type="search"
                value={slotSearch}
                onChange={(e) => setSlotSearch(e.target.value)}
                placeholder={`Search within ${activeSlot.label}...`}
                className="h-9 w-full rounded-xl border border-border bg-bg pl-9 pr-3 text-sm text-text"
              />
            </div>

            {slotCandidates.length === 0 ? (
              <div className="rounded-xl border border-border bg-bg p-8 text-center text-sm text-muted">
                No compatible parts found for this slot with your current selection.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {slotCandidates.map((p) => {
                  const isChosen = slotSelections[activeSlot.id]?.product.id === p.id;
                  return (
                    <div
                      key={p.id}
                      className={`flex flex-col justify-between rounded-xl border p-3 transition-colors ${
                        isChosen ? "border-primary bg-primary/10" : "border-border bg-bg"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-muted">
                          <span>{p.brand}</span>
                          <span className="font-mono">{p.sku}</span>
                        </div>
                        <p className="font-heading text-sm font-semibold text-text flex items-center gap-1.5">
                          <Cpu className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span className="truncate">{p.name}</span>
                        </p>
                        <p className="text-xs text-muted line-clamp-2">{p.short_description}</p>
                      </div>
                      <div className="mt-3 flex items-center justify-between pt-2 border-t border-border/50">
                        <span className="font-mono text-sm font-bold">
                          {isShopLive ? formatINR(p.price_paise) : "Coming soon"}
                        </span>
                        <Button
                          size="sm"
                          variant={isChosen ? "secondary" : "primary"}
                          onClick={() =>
                            setSlotSelections((prev) => ({
                              ...prev,
                              [activeSlot.id]: {
                                product: p,
                                quantity: activeSlot.defaultQty,
                              },
                            }))
                          }
                        >
                          {isChosen ? "Selected" : `Select (x${activeSlot.defaultQty})`}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
