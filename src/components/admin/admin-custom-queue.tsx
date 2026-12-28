"use client";

import { useState } from "react";
import { FileDown, Send, AlertTriangle } from "lucide-react";
import type { CustomRequest, CustomRequestStatus } from "@/lib/custom/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/toast";

const STATUS_OPTIONS: CustomRequestStatus[] = [
  "submitted",
  "needs_review",
  "in_review",
  "needs_info",
  "quoted",
  "accepted",
  "in_progress",
  "shipped",
  "completed",
  "declined",
  "cancelled",
];

export function AdminCustomQueue({
  initialRequests,
}: {
  initialRequests: CustomRequest[];
}) {
  const [requests, setRequests] = useState(initialRequests);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialRequests[0]?.id ?? null
  );
  const [subtotalInr, setSubtotalInr] = useState("");
  const [gstRate, setGstRate] = useState("18");
  const [validUntil, setValidUntil] = useState(() =>
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
  );
  const [quoteNotes, setQuoteNotes] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [declineReason, setDeclineReason] = useState("");
  const [busy, setBusy] = useState(false);

  const filtered =
    filterStatus === "all"
      ? requests
      : requests.filter((r) => r.status === filterStatus);
  const selected = requests.find((r) => r.id === selectedId) ?? null;

  const handleDownloadFile = async (requestId: string, fileId: string) => {
    const res = await fetch(`/api/custom/${encodeURIComponent(requestId)}`);
    if (!res.ok) {
      toast("Could not fetch signed URL", { type: "error" });
      return;
    }
    const data = (await res.json()) as {
      request: { files: Array<{ fileId: string; downloadUrl?: string | null }> };
    };
    const file = data.request.files.find((f) => f.fileId === fileId);
    if (file?.downloadUrl) {
      window.open(file.downloadUrl, "_blank", "noopener,noreferrer");
    } else {
      toast("File URL unavailable", { type: "error" });
    }
  };

  const patchRequest = async (payload: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/custom", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: CustomRequestStatus;
        error?: string;
      };
      if (!res.ok) {
        toast(data.error || "Update failed", { type: "error" });
        return false;
      }
      if (data.status && selected) {
        setRequests((prev) =>
          prev.map((r) =>
            r.id === selected.id
              ? {
                  ...r,
                  status: data.status!,
                  internalNotes:
                    typeof payload.internalNotes === "string"
                      ? payload.internalNotes
                      : r.internalNotes,
                }
              : r
          )
        );
      }
      toast("Custom request updated", { type: "success" });
      return true;
    } finally {
      setBusy(false);
    }
  };

  const handleSendQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const sub = Number.parseInt(subtotalInr, 10);
    if (!Number.isFinite(sub) || sub <= 0) {
      toast("Enter a valid integer INR subtotal", { type: "error" });
      return;
    }
    await patchRequest({
      id: selected.id,
      quote: {
        subtotalInr: sub,
        gstRate: Number.parseInt(gstRate, 10) || 18,
        validUntil,
        notes: quoteNotes,
      },
      internalNotes: internalNotes || selected.internalNotes || "",
    });
  };

  return (
    <div data-testid="admin-custom-queue" className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold text-text">
            Queue ({filtered.length})
          </h2>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-9 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
          >
            <option value="all">All statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="space-y-2 max-h-[70vh] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-border bg-surface p-6 text-center text-xs text-muted">
              No custom requests match this filter.
            </div>
          ) : (
            filtered.map((req) => (
              <button
                key={req.id}
                type="button"
                onClick={() => {
                  setSelectedId(req.id);
                  setInternalNotes(req.internalNotes ?? "");
                }}
                className={`w-full text-left rounded-xl border p-3.5 text-xs transition-colors ${
                  selected?.id === req.id
                    ? "border-primary bg-primary/10"
                    : "border-border bg-surface hover:bg-surface-2"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-text truncate">{req.title}</span>
                  <Badge variant={req.status === "needs_review" ? "warning" : "muted"}>
                    {req.status}
                  </Badge>
                </div>
                <p className="mt-1 text-muted">
                  {req.type} &bull; Qty {req.quantity} &bull; {req.userEmail || req.userId}
                </p>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="lg:col-span-7">
        {!selected ? (
          <div className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-muted">
            Select a request from the queue to review, download files, or send a quote.
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-surface p-6 space-y-5 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-heading text-lg font-bold text-text">{selected.title}</h3>
                <p className="text-muted">
                  ID: <span className="font-mono">{selected.id}</span> &bull;{" "}
                  {selected.userEmail || selected.userId} &bull; Rights accepted{" "}
                  {new Date(selected.rightsAcceptedAt).toLocaleDateString("en-IN")}
                </p>
              </div>
              <select
                value={selected.status}
                disabled={busy}
                onChange={(e) =>
                  patchRequest({ id: selected.id, status: e.target.value })
                }
                className="h-9 rounded-lg border border-border bg-bg px-2.5 text-xs text-text"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            {selected.prohibitedFlagReason && (
              <div className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 p-3 text-warning">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>Flagged on submission: {selected.prohibitedFlagReason}</span>
              </div>
            )}

            <div className="rounded-xl border border-border bg-bg p-3.5 space-y-1.5">
              <p className="font-semibold text-text">Description</p>
              <p className="whitespace-pre-wrap text-text">{selected.description}</p>
              <div className="flex flex-wrap gap-3 pt-2 text-muted">
                <span>Qty: {selected.quantity}</span>
                {selected.materialChoice && <span>Material: {selected.materialChoice}</span>}
                {selected.colourChoice && <span>Colour: {selected.colourChoice}</span>}
                {selected.finishChoice && <span>Finish: {selected.finishChoice}</span>}
                {selected.budgetInr && <span>Budget: Rs. {selected.budgetInr}</span>}
              </div>
            </div>

            {selected.files.length > 0 && (
              <div className="space-y-2">
                <p className="font-semibold text-text">Uploaded Files</p>
                <div className="space-y-1.5">
                  {selected.files.map((f) => (
                    <div
                      key={f.fileId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-bg px-3 py-2"
                    >
                      <div>
                        <span className="font-medium text-text">{f.name}</span>{" "}
                        <span className="text-muted">
                          ({Math.round(f.sizeBytes / 1024)} KB)
                        </span>
                        {f.stlMetrics && (
                          <div className="text-[11px] text-primary">
                            {f.stlMetrics.dimensionsMm.x} &times; {f.stlMetrics.dimensionsMm.y} &times;{" "}
                            {f.stlMetrics.dimensionsMm.z} mm &bull; {f.stlMetrics.volumeCm3} cm&sup3;
                          </div>
                        )}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleDownloadFile(selected.id, f.fileId)}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        Download
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="font-semibold text-text">
                Internal Notes (never visible to user)
              </label>
              <div className="flex gap-2">
                <Input
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  placeholder="Sourcing, filament notes, internal review..."
                  className="text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    patchRequest({ id: selected.id, internalNotes })
                  }
                >
                  Save Note
                </Button>
              </div>
            </div>

            <form
              onSubmit={handleSendQuote}
              data-testid="admin-custom-quote-form"
              className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3"
            >
              <p className="font-semibold text-text text-sm">Send Quote (Integer INR)</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-muted">Subtotal (INR)</label>
                  <Input
                    type="number"
                    min={1}
                    required
                    value={subtotalInr}
                    onChange={(e) => setSubtotalInr(e.target.value)}
                    placeholder="e.g. 1200"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-muted">GST %</label>
                  <Input
                    type="number"
                    min={0}
                    max={28}
                    value={gstRate}
                    onChange={(e) => setGstRate(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-muted">Valid Until</label>
                  <Input
                    type="date"
                    required
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                  />
                </div>
              </div>
              <Input
                placeholder="Quote notes (lead time, tolerances, shipping)..."
                value={quoteNotes}
                onChange={(e) => setQuoteNotes(e.target.value)}
              />
              <Button type="submit" size="sm" disabled={busy}>
                <Send className="h-3.5 w-3.5" />
                Send Quote
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <Input
                placeholder="Decline reason (if declining)..."
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                className="flex-1 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy || !declineReason.trim()}
                onClick={() =>
                  patchRequest({
                    id: selected.id,
                    status: "declined",
                    declineReason,
                  })
                }
              >
                Decline with Reason
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
