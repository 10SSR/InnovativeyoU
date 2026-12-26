"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  HelpCircle,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { MAX_POST_IMAGES } from "@/lib/community/constants";
import { useCommunity } from "./community-context";
import { formatINR } from "@/lib/utils/format";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { toast } from "@/components/ui/toast";
import type { PartUsedRef, PostMedia } from "@/types/community";

interface CatalogueHit {
  id: string;
  sku: string;
  name: string;
  pricePaise: number;
  stockQty?: number;
}

type DraftType = "photo" | "project" | "teammate";

export function CreatePostModal() {
  const isShopLive = useIsShopLive();
  const router = useRouter();
  const { createOpen, setCreateOpen, isSignedIn, profile, notifyPostCreated } = useCommunity();

  const [postType, setPostType] = useState<DraftType>("photo");
  const [caption, setCaption] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [media, setMedia] = useState<PostMedia[]>([]);
  const [uploading, setUploading] = useState(false);

  // Parts picker state (for Project posts)
  const [parts, setParts] = useState<(PartUsedRef & { name?: string })[]>([]);
  const [partQuery, setPartQuery] = useState("");
  const [partHits, setPartHits] = useState<CatalogueHit[]>([]);
  const [searchingParts, setSearchingParts] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = partQuery.trim();
    if (trimmed.length < 2) {
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearchingParts(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        if (!res.ok) return;
        const data = await res.json();
        const products = Array.isArray(data.products) ? data.products : [];
        setPartHits(
          products.slice(0, 8).map((p: Record<string, unknown>) => ({
            id: String(p.id ?? p.sku ?? ""),
            sku: String(p.sku ?? ""),
            name: String(p.name ?? ""),
            pricePaise: Number(p.pricePaise ?? p.price_paise ?? 0),
            stockQty: typeof p.stockQty === "number" ? p.stockQty : undefined,
          }))
        );
      } catch {
        // ignore
      } finally {
        setSearchingParts(false);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [partQuery]);

  if (!createOpen) return null;

  const resetAndClose = () => {
    setError(null);
    setCreateOpen(false);
  };

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    if (media.length + files.length > MAX_POST_IMAGES) {
      setError(`You can upload up to ${MAX_POST_IMAGES} images per post.`);
      return;
    }

    setUploading(true);
    setError(null);
    try {
      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/community/upload", { method: "POST", body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || `Failed to upload ${file.name}.`);
          continue;
        }
        setMedia((prev) => [
          ...prev,
          {
            url: data.url,
            kind: data.kind === "video" ? "video" : "image",
            alt: "",
            storagePath: data.storagePath,
          },
        ]);
      }
    } catch {
      setError("Upload failed. Please try again.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const moveMedia = (idx: number, dir: -1 | 1) => {
    setMedia((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target]!, next[idx]!];
      return next;
    });
  };

  const updateAlt = (idx: number, alt: string) => {
    setMedia((prev) => prev.map((m, i) => (i === idx ? { ...m, alt } : m)));
  };

  const removeMedia = (idx: number) => {
    setMedia((prev) => prev.filter((_, i) => i !== idx));
  };

  const addPart = (hit: CatalogueHit) => {
    if (!hit.sku) return;
    setParts((prev) => {
      const existing = prev.find((p) => p.sku === hit.sku);
      if (existing) {
        return prev.map((p) => (p.sku === hit.sku ? { ...p, qty: p.qty + 1 } : p));
      }
      return [...prev, { sku: hit.sku, name: hit.name, qty: 1, note: "" }];
    });
    setPartQuery("");
    setPartHits([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setError("Please sign in to post.");
      return;
    }
    if (!profile?.onboarded) {
      setError("Please complete your Innovator profile first.");
      return;
    }
    if (!caption.trim() && media.length === 0) {
      setError("Add a caption or at least one image.");
      return;
    }

    setSubmitting(true);
    setError(null);
    const tags = tagsText
      .split(/[,\s]+/)
      .map((t) => t.replace(/^#/, "").trim())
      .filter(Boolean);

    try {
      const res = await fetch("/api/community/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: postType,
          caption: caption.trim(),
          media,
          tags,
          partsUsed:
            postType === "project"
              ? parts.map(({ sku, qty, note }) => ({ sku, qty, note: note?.trim() || undefined }))
              : [],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not publish post.");
        return;
      }

      if (data.flagged) {
        toast("Post sent for moderation review before going live.", { type: "info" });
      } else {
        toast("Post published!", { type: "success" });
      }
      if (data.post?.id) {
        notifyPostCreated(data.post.id);
      }
      setCaption("");
      setTagsText("");
      setMedia([]);
      setParts([]);
      setCreateOpen(false);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-post-title"
      data-testid="community-create-modal"
    >
      <div className="iyu-comm-card iyu-comm-sheet-in flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-b-none sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 id="create-post-title" className="font-heading text-lg font-bold text-text">
            Create
          </h2>
          <button
            type="button"
            onClick={resetAndClose}
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-text"
            aria-label="Close create dialog"
            data-testid="community-create-close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {!isSignedIn ? (
            <div className="space-y-4 py-8 text-center">
              <p className="text-sm text-muted">Sign in to share posts with the community.</p>
              <Link
                href="/sign-in?next=/community"
                onClick={resetAndClose}
                className="iyu-comm-btn-primary inline-flex items-center px-6 text-sm"
              >
                Sign in
              </Link>
            </div>
          ) : !profile?.onboarded ? (
            <div className="space-y-4 py-8 text-center">
              <p className="text-sm text-muted">
                Complete your Innovator profile (username + age gate) before posting.
              </p>
              <Link
                href="/community/onboarding"
                onClick={resetAndClose}
                className="iyu-comm-btn-primary inline-flex items-center px-6 text-sm"
              >
                Set up profile
              </Link>
            </div>
          ) : (
            <form id="create-post-form" onSubmit={handleSubmit} className="space-y-5">
              {/* Type selector */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => setPostType("photo")}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                    postType === "photo"
                      ? "border-primary bg-primary text-primary-fg"
                      : "border-border bg-surface-2 text-text hover:bg-bg"
                  }`}
                  data-testid="community-create-type-photo"
                >
                  <ImageIcon className="h-4 w-4" />
                  Photo
                </button>
                <button
                  type="button"
                  onClick={() => setPostType("project")}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                    postType === "project"
                      ? "border-primary bg-primary text-primary-fg"
                      : "border-border bg-surface-2 text-text hover:bg-bg"
                  }`}
                  data-testid="community-create-type-project"
                >
                  <Wrench className="h-4 w-4" />
                  Project
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetAndClose();
                    router.push("/community/qa?ask=1");
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3 text-xs font-semibold text-text hover:bg-bg"
                  data-testid="community-create-type-question"
                >
                  <HelpCircle className="h-4 w-4" />
                  Question
                </button>
                <button
                  type="button"
                  onClick={() => setPostType("teammate")}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                    postType === "teammate"
                      ? "border-primary bg-primary text-primary-fg"
                      : "border-border bg-surface-2 text-text hover:bg-bg"
                  }`}
                  data-testid="community-create-type-teammate"
                >
                  <Users className="h-4 w-4" />
                  Teammates
                </button>
              </div>

              {/* Media uploader (crop-free preview, reorder, alt text) */}
              <div className="space-y-3">
                <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-surface-2/60 px-4 py-3 text-sm font-medium text-text hover:bg-surface-2">
                  <Upload className="h-4 w-4 text-accent" aria-hidden="true" />
                  {uploading
                    ? "Uploading…"
                    : `Add photos (${media.length}/${MAX_POST_IMAGES})`}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    multiple
                    onChange={handleFiles}
                    disabled={uploading || media.length >= MAX_POST_IMAGES}
                    className="sr-only"
                    data-testid="community-create-file-input"
                  />
                </label>

                {media.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {media.map((item, idx) => (
                      <div
                        key={`${item.url}-${idx}`}
                        className="space-y-2 rounded-xl border border-border bg-surface-2/50 p-2.5"
                      >
                        <div className="relative flex h-44 items-center justify-center overflow-hidden rounded-lg bg-surface">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.url}
                            alt={item.alt || `Upload ${idx + 1}`}
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <input
                          type="text"
                          value={item.alt}
                          onChange={(e) => updateAlt(idx, e.target.value)}
                          placeholder="Alt text (describe image for accessibility)"
                          maxLength={400}
                          className="iyu-comm-input min-h-[38px] text-xs"
                          data-testid={`community-create-alt-${idx}`}
                        />
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => moveMedia(idx, -1)}
                              disabled={idx === 0}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface disabled:opacity-40"
                              aria-label="Move image left"
                            >
                              <ArrowLeft className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveMedia(idx, 1)}
                              disabled={idx === media.length - 1}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface disabled:opacity-40"
                              aria-label="Move image right"
                            >
                              <ArrowRight className="h-4 w-4" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeMedia(idx)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-danger hover:bg-surface-2"
                            aria-label="Remove image"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Caption */}
              <div>
                <label htmlFor="create-caption" className="mb-1 block text-xs font-semibold text-text">
                  Caption
                </label>
                <textarea
                  id="create-caption"
                  rows={4}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={2200}
                  placeholder="Share what you built, what you learned, or mention @innovators..."
                  className="iyu-comm-input resize-none"
                  data-testid="community-create-caption"
                />
              </div>

              {/* Tags */}
              <div>
                <label htmlFor="create-tags" className="mb-1 block text-xs font-semibold text-text">
                  Tags
                </label>
                <input
                  id="create-tags"
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="esp32, robotics, iot"
                  className="iyu-comm-input"
                  data-testid="community-create-tags"
                />
              </div>

              {/* Parts used picker (Project posts only) */}
              {postType === "project" && (
                <div className="space-y-3 rounded-xl border border-border bg-surface-2/40 p-3.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-text">
                    Parts used (from InnovativeyoU catalogue)
                  </h3>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      type="search"
                      value={partQuery}
                      onChange={(e) => setPartQuery(e.target.value)}
                      placeholder="Search by product name or SKU..."
                      className="iyu-comm-input bg-surface pl-9"
                      data-testid="community-create-parts-search"
                    />
                  </div>
                  {searchingParts && <p className="text-xs text-muted">Searching catalogue…</p>}
                  {partHits.length > 0 && (
                    <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-surface">
                      {partHits.map((hit) => (
                        <li key={hit.sku}>
                          <button
                            type="button"
                            onClick={() => addPart(hit)}
                            className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-surface-2"
                            data-testid={`community-part-hit-${hit.sku}`}
                          >
                            <span className="min-w-0 flex-1 truncate font-medium text-text">
                              {hit.name}{" "}
                              <span className="text-muted">({hit.sku})</span>
                            </span>
                            <span className="shrink-0 font-semibold text-text">
                              {isShopLive && hit.pricePaise > 0
                                ? formatINR(hit.pricePaise)
                                : "Coming soon"}
                            </span>
                            <Plus className="h-4 w-4 shrink-0 text-accent" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {parts.length > 0 && (
                    <ul className="space-y-2">
                      {parts.map((part) => (
                        <li
                          key={part.sku}
                          className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-2 text-xs"
                        >
                          <span className="min-w-0 flex-1 truncate font-medium text-text">
                            {part.name || part.sku}
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={999}
                            value={part.qty}
                            onChange={(e) =>
                              setParts((prev) =>
                                prev.map((p) =>
                                  p.sku === part.sku
                                    ? { ...p, qty: Math.max(1, Number(e.target.value) || 1) }
                                    : p
                                )
                              )
                            }
                            aria-label={`Quantity for ${part.sku}`}
                            className="h-9 w-16 rounded-lg border border-border bg-surface-2 px-2 text-center"
                          />
                          <input
                            type="text"
                            value={part.note ?? ""}
                            onChange={(e) =>
                              setParts((prev) =>
                                prev.map((p) =>
                                  p.sku === part.sku ? { ...p, note: e.target.value } : p
                                )
                              )
                            }
                            placeholder="Note (optional)"
                            className="h-9 flex-1 rounded-lg border border-border bg-surface-2 px-2"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setParts((prev) => prev.filter((p) => p.sku !== part.sku))
                            }
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-danger hover:bg-surface-2"
                            aria-label={`Remove ${part.sku}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {error && (
                <p className="text-sm text-danger" role="alert" data-testid="community-create-error">
                  {error}
                </p>
              )}
            </form>
          )}
        </div>

        {/* Footer */}
        {isSignedIn && profile?.onboarded && (
          <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
            <button
              type="button"
              onClick={resetAndClose}
              className="iyu-comm-btn-secondary px-5 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-post-form"
              disabled={submitting || uploading}
              className="iyu-comm-btn-primary px-6 text-sm"
              data-testid="community-create-submit"
            >
              {submitting ? "Posting…" : "Post"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
