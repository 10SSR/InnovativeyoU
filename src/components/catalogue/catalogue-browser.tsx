"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Check,
  GitCompareArrows,
  Heart,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  CATALOGUE_200,
  CATALOGUE_FAMILY_LABELS,
  buildCatalogueDesign,
  searchCatalogue200,
  type CatalogueController,
  type CatalogueDifficulty,
  type CatalogueEntry,
  type CatalogueFamily,
} from "@/lib/catalogue200";
import { makeStudioIsoThumbnail } from "@/lib/history/adapters/thumbnails";
import { toast } from "@/components/ui/toast";

const FAV_KEY = "iyou_cat_favs_v1";
const PARTS_KEY = "iyou_cat_parts_v1";
const REQ_KEY = "iyou_cat_requests_v1";

function EntryThumb({ entry }: { entry: CatalogueEntry }) {
  const src = useMemo(() => {
    const built = buildCatalogueDesign(entry);
    return makeStudioIsoThumbnail(built.spec);
  }, [entry]);
  if (!src) {
    return (
      <div className="flex h-36 w-full items-center justify-center rounded-xl bg-background text-[11px] text-muted">
        {entry.categoryLabel}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={entry.displayName}
      loading="lazy"
      className="h-36 w-full rounded-xl border border-border/60 bg-black object-contain"
    />
  );
}

export function CatalogueBrowser() {
  const [query, setQuery] = useState("");
  const [familyFilter, setFamilyFilter] = useState<CatalogueFamily | "all">("all");
  const [diffFilter, setDiffFilter] = useState<CatalogueDifficulty | "all">("all");
  const [ctrlFilter, setCtrlFilter] = useState<CatalogueController | "all">("all");
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [page, setPage] = useState(1);

  const [favs, setFavs] = useState<string[]>([]);
  const [myPartsIds, setMyPartsIds] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [showPartsList, setShowPartsList] = useState(false);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [reqText, setReqText] = useState("");

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const f = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]");
        if (Array.isArray(f)) setFavs(f);
        const mp = JSON.parse(localStorage.getItem(PARTS_KEY) ?? "[]");
        if (Array.isArray(mp)) setMyPartsIds(mp);
      } catch {
        // ignore storage errors
      }
    });
  }, []);

  const toggleFav = (id: string) => {
    setFavs((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(FAV_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const toggleMyParts = (id: string) => {
    setMyPartsIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(PARTS_KEY, JSON.stringify(next));
      } catch {}
      toast(next.includes(id) ? "Saved to My parts list" : "Removed from My parts list", { type: "info" });
      return next;
    });
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1]!, id];
      return [...prev, id];
    });
  };

  const filtered = useMemo(() => {
    const base = query.trim()
      ? searchCatalogue200(query, 200).map((h) => h.entry)
      : CATALOGUE_200;
    return base.filter((e) => {
      if (familyFilter !== "all" && e.family !== familyFilter) return false;
      if (diffFilter !== "all" && e.difficulty !== diffFilter) return false;
      if (ctrlFilter !== "all" && e.controller !== ctrlFilter) return false;
      if (onlyFavs && !favs.includes(e.id)) return false;
      return true;
    });
  }, [query, familyFilter, diffFilter, ctrlFilter, onlyFavs, favs]);

  const pageSize = 24;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageEntries = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const compareEntries = compareIds
    .map((id) => CATALOGUE_200.find((e) => e.id === id))
    .filter((e): e is CatalogueEntry => Boolean(e));

  const aggregatedParts = useMemo(() => {
    const counts = new Map<string, { label: string; key: string; qty: number }>();
    for (const id of myPartsIds) {
      const e = CATALOGUE_200.find((x) => x.id === id);
      if (!e) continue;
      const spec = buildCatalogueDesign(e).spec;
      for (const p of spec.parts) {
        const cur = counts.get(p.libraryKey) ?? { label: p.label, key: p.libraryKey, qty: 0 };
        cur.qty += 1;
        counts.set(p.libraryKey, cur);
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.qty - a.qty);
  }, [myPartsIds]);

  const submitDesignRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (reqText.trim().length < 3) return;
    try {
      const prev = JSON.parse(localStorage.getItem(REQ_KEY) ?? "[]");
      localStorage.setItem(
        REQ_KEY,
        JSON.stringify([{ text: reqText.trim(), at: new Date().toISOString() }, ...prev].slice(0, 50))
      );
    } catch {}
    toast("Design request logged locally!", { type: "success" });
    setReqText("");
    setShowRequestModal(false);
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-[11px] font-medium text-foreground">
            <Sparkles className="h-3 w-3 text-primary" /> 200 Original Parametric Designs
          </span>
          <h1 className="font-heading text-3xl font-bold tracking-tight">Design Catalogue</h1>
          <p className="text-sm text-muted">
            Original concept. Not affiliated with any brand. Every entry includes 3D, explode, checked wiring, drawing, parts list, and pin-synced starter code.
            <span className="ml-2 rounded-full border border-border px-2 py-0.5 text-[11px]">Shop: Coming soon (no prices)</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="cat-my-parts-toggle"
            onClick={() => setShowPartsList(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-2 text-xs font-medium hover:bg-muted/10"
          >
            <Bookmark className="h-3.5 w-3.5" /> My parts list ({myPartsIds.length})
          </button>
          <button
            type="button"
            data-testid="cat-compare-open"
            disabled={compareEntries.length < 2}
            onClick={() => setShowCompare(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-2 text-xs font-medium hover:bg-muted/10 disabled:opacity-40"
          >
            <GitCompareArrows className="h-3.5 w-3.5" /> Compare ({compareEntries.length}/2)
          </button>
          <button
            type="button"
            data-testid="cat-request-design-btn"
            onClick={() => setShowRequestModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-fg hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" /> Request a design
          </button>
        </div>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-border bg-surface p-3.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            data-testid="cat-search-input"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by alias, type, or typo (e.g. mustng, tank, cinewhoop)…"
            className="w-full rounded-full border border-border bg-background py-2 pl-9 pr-3 text-xs outline-none focus:border-primary"
          />
        </div>
        <select
          aria-label="Category"
          data-testid="cat-filter-family"
          value={familyFilter}
          onChange={(e) => {
            setFamilyFilter(e.target.value as CatalogueFamily | "all");
            setPage(1);
          }}
          className="rounded-full border border-border bg-background px-3 py-2 text-xs"
        >
          <option value="all">All categories ({CATALOGUE_200.length})</option>
          {(Object.keys(CATALOGUE_FAMILY_LABELS) as CatalogueFamily[]).map((f) => (
            <option key={f} value={f}>
              {CATALOGUE_FAMILY_LABELS[f]}
            </option>
          ))}
        </select>
        <select
          aria-label="Difficulty"
          data-testid="cat-filter-difficulty"
          value={diffFilter}
          onChange={(e) => {
            setDiffFilter(e.target.value as CatalogueDifficulty | "all");
            setPage(1);
          }}
          className="rounded-full border border-border bg-background px-3 py-2 text-xs"
        >
          <option value="all">All difficulties</option>
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>
        <select
          aria-label="Controller"
          data-testid="cat-filter-controller"
          value={ctrlFilter}
          onChange={(e) => {
            setCtrlFilter(e.target.value as CatalogueController | "all");
            setPage(1);
          }}
          className="rounded-full border border-border bg-background px-3 py-2 text-xs"
        >
          <option value="all">All controllers</option>
          <option value="esp32_devkit">ESP32</option>
          <option value="arduino_uno">Arduino Uno</option>
          <option value="arduino_nano">Arduino Nano</option>
          <option value="flight_controller_board">Flight Controller</option>
        </select>
        <button
          type="button"
          data-testid="cat-filter-favs"
          onClick={() => {
            setOnlyFavs((v) => !v);
            setPage(1);
          }}
          className={`inline-flex items-center gap-1 rounded-full border px-3 py-2 text-xs ${
            onlyFavs ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted"
          }`}
        >
          <Heart className="h-3.5 w-3.5" /> Favourites ({favs.length})
        </button>
      </div>

      <div className="flex items-center justify-between text-xs text-muted">
        <span data-testid="cat-result-count">
          Showing {pageEntries.length} of {filtered.length} designs
        </span>
        <span>All entries are marked <strong className="text-foreground">Draft</strong> until verified by an admin.</span>
      </div>

      {/* Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="cat-grid">
        {pageEntries.map((entry) => {
          const isFav = favs.includes(entry.id);
          const inParts = myPartsIds.includes(entry.id);
          const inCmp = compareIds.includes(entry.id);
          return (
            <div
              key={entry.id}
              data-testid={`cat-card-${entry.id}`}
              className="flex flex-col gap-2.5 rounded-2xl border border-border bg-surface p-3 transition-colors hover:border-primary/50"
            >
              <Link href={`/catalogue/${entry.id}`} className="block space-y-2">
                <EntryThumb entry={entry} />
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-heading text-sm font-semibold leading-snug">{entry.displayName}</h2>
                    <p className="text-[11px] text-muted">{entry.categoryLabel}</p>
                  </div>
                  <span className="shrink-0 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                    {entry.status === "verified" ? "Verified" : "Draft"}
                  </span>
                </div>
              </Link>
              <div className="flex flex-wrap gap-1 text-[10px] text-muted">
                <span className="rounded-full border border-border px-2 py-0.5 capitalize">{entry.difficulty}</span>
                <span className="rounded-full border border-border px-2 py-0.5 font-mono">{entry.controller.replace("_devkit", "").replace("_board", "")}</span>
                <span className="rounded-full border border-border px-2 py-0.5 font-mono">{entry.sizeMm[0]}×{entry.sizeMm[2]} mm</span>
              </div>
              <div className="mt-auto flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  aria-label="Favourite"
                  onClick={() => toggleFav(entry.id)}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-full border ${
                    isFav ? "border-red-500/60 bg-red-500/15 text-red-400" : "border-border text-muted hover:text-foreground"
                  }`}
                >
                  <Heart className="h-3.5 w-3.5" fill={isFav ? "currentColor" : "none"} />
                </button>
                <button
                  type="button"
                  aria-label="Compare"
                  onClick={() => toggleCompare(entry.id)}
                  className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] ${
                    inCmp ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted hover:text-foreground"
                  }`}
                >
                  {inCmp ? <Check className="h-3 w-3" /> : <GitCompareArrows className="h-3 w-3" />}
                  Compare
                </button>
                <button
                  type="button"
                  onClick={() => toggleMyParts(entry.id)}
                  className={`ml-auto inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] ${
                    inParts ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted hover:text-foreground"
                  }`}
                >
                  <Bookmark className="h-3 w-3" /> {inParts ? "Saved" : "Parts"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-full border border-border px-3.5 py-1.5 text-xs disabled:opacity-40"
          >
            Prev
          </button>
          <span className="text-xs font-mono text-muted">
            Page {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-full border border-border px-3.5 py-1.5 text-xs disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {/* Compare modal */}
      {showCompare && compareEntries.length === 2 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-3xl space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold">Compare designs</h2>
              <button type="button" onClick={() => setShowCompare(false)} className="rounded-full p-1 hover:bg-muted/10"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {compareEntries.map((ce) => (
                <div key={ce.id} className="space-y-2 rounded-xl border border-border bg-background p-3.5 text-xs">
                  <EntryThumb entry={ce} />
                  <h3 className="font-semibold text-sm">{ce.displayName}</h3>
                  <div className="text-muted">Category: <span className="text-foreground">{ce.categoryLabel}</span></div>
                  <div className="text-muted">Difficulty: <span className="capitalize text-foreground">{ce.difficulty}</span></div>
                  <div className="text-muted">Controller: <span className="font-mono text-foreground">{ce.controller}</span></div>
                  <div className="text-muted">Size: <span className="font-mono text-foreground">{ce.sizeMm.join("×")} mm</span></div>
                  <div className="text-muted">Features: <span className="text-foreground">{ce.features.join(", ")}</span></div>
                  <Link href={`/catalogue/${ce.id}`} className="mt-2 inline-flex rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-primary-fg">Open design</Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* My Parts List Drawer */}
      {showPartsList && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold">My parts list (no prices — shop coming soon)</h2>
              <button type="button" onClick={() => setShowPartsList(false)} className="rounded-full p-1 hover:bg-muted/10"><X className="h-4 w-4" /></button>
            </div>
            {aggregatedParts.length === 0 ? (
              <p className="text-xs text-muted">Click &ldquo;Parts&rdquo; on any design card to collect components here.</p>
            ) : (
              <ul className="max-h-72 space-y-1.5 overflow-auto text-xs">
                {aggregatedParts.map((item) => (
                  <li key={item.key} className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2">
                    <span>{item.label} <span className="font-mono text-[10px] text-muted">({item.key})</span></span>
                    <span className="font-mono font-semibold">×{item.qty}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Request a design modal */}
      {showRequestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <form onSubmit={submitDesignRequest} className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-base font-bold">Request a design</h2>
              <button type="button" onClick={() => setShowRequestModal(false)} className="rounded-full p-1 hover:bg-muted/10"><X className="h-4 w-4" /></button>
            </div>
            <p className="text-xs text-muted">Tell us what vehicle, robot, or IoT project to add next to the catalogue.</p>
            <textarea
              value={reqText}
              onChange={(e) => setReqText(e.target.value)}
              rows={3}
              placeholder="e.g. Dual-arm sorting conveyor with colour sensor…"
              className="w-full rounded-xl border border-border bg-background p-3 text-xs outline-none focus:border-primary"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowRequestModal(false)} className="rounded-full border border-border px-4 py-1.5 text-xs">Cancel</button>
              <button type="submit" className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-fg">Submit request</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
