"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, MessageSquare, CheckCircle2, XCircle, Trash2 } from "lucide-react";
import type { CustomRequest } from "@/lib/custom/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

interface RequestDetailBundle {
  events: Array<{ id: string; status: string; note: string; createdAt: string }>;
  messages: Array<{ id: string; senderRole: string; text: string; createdAt: string }>;
}

export function CustomRequestsClient({
  initialRequests,
}: {
  initialRequests: CustomRequest[];
}) {
  const [requests, setRequests] = useState(initialRequests);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detailsById, setDetailsById] = useState<Record<string, RequestDetailBundle>>({});
  const [msgText, setMsgText] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const toggleExpand = async (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    if (!detailsById[id]) {
      const res = await fetch(`/api/custom/${encodeURIComponent(id)}`);
      if (res.ok) {
        const data = (await res.json()) as RequestDetailBundle;
        setDetailsById((prev) => ({
          ...prev,
          [id]: { events: data.events ?? [], messages: data.messages ?? [] },
        }));
      }
    }
  };

  const handleAction = async (
    id: string,
    action: "accept_quote" | "decline_quote" | "cancel"
  ) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/custom/${encodeURIComponent(id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        toast("Action failed", { type: "error" });
        return;
      }
      const data = (await res.json()) as { status: CustomRequest["status"] };
      setRequests((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: data.status } : r))
      );
      toast(
        action === "accept_quote"
          ? "Quote accepted! Our team will send payment instructions manually."
          : "Status updated",
        { type: "success" }
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSendMessage = async (id: string) => {
    const text = msgText.trim();
    if (!text) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/custom/${encodeURIComponent(id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "message", text }),
      });
      if (res.ok) {
        setDetailsById((prev) => ({
          ...prev,
          [id]: {
            events: prev[id]?.events ?? [],
            messages: [
              ...(prev[id]?.messages ?? []),
              {
                id: `local-${Date.now()}`,
                senderRole: "customer",
                text,
                createdAt: new Date().toISOString(),
              },
            ],
          },
        }));
        setMsgText("");
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/custom/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setRequests((prev) => prev.filter((r) => r.id !== id));
        toast("Request deleted", { type: "success" });
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">
            My Custom Project Requests
          </h1>
          <p className="text-sm text-muted">
            Track status updates, review quotes with GST, and message our engineering team.
          </p>
        </div>
        <Link href="/custom/new">
          <Button size="sm">
            <Plus className="h-4 w-4" />
            New Request
          </Button>
        </Link>
      </div>

      {requests.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface p-10 text-center space-y-3">
          <p className="font-heading text-base font-semibold text-text">
            No custom requests yet
          </p>
          <p className="text-sm text-muted">
            Upload an STL or describe a custom enclosure or electronics build.
          </p>
          <Link href="/custom/new">
            <Button size="sm">Start Custom Request</Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => {
            const bundle = detailsById[req.id];
            const isExpanded = expandedId === req.id;

            return (
              <div
                key={req.id}
                data-testid={`custom-request-row-${req.id}`}
                className="rounded-2xl border border-border bg-surface p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-heading text-base font-bold text-text">
                        {req.title}
                      </h2>
                      <Badge variant="muted">{req.type}</Badge>
                      <Badge
                        variant={
                          req.status === "accepted" || req.status === "completed"
                            ? "success"
                            : req.status === "declined" || req.status === "needs_review"
                              ? "warning"
                              : "default"
                        }
                      >
                        {req.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted">
                      ID: <span className="font-mono">{req.id}</span> &bull; Qty: {req.quantity} &bull;{" "}
                      Submitted {new Date(req.createdAt).toLocaleDateString("en-IN")}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => toggleExpand(req.id)}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      {isExpanded ? "Hide Details" : "Timeline & Messages"}
                    </Button>
                    {(req.status === "declined" || req.status === "cancelled") && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busyId === req.id}
                        onClick={() => handleDelete(req.id)}
                        aria-label={`Delete ${req.title}`}
                      >
                        <Trash2 className="h-4 w-4 text-danger" />
                      </Button>
                    )}
                  </div>
                </div>

                {req.quote && (
                  <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm text-text">Official Quote</strong>
                      <span className="text-muted">
                        Valid until {new Date(req.quote.validUntil).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                    <div className="grid gap-1 sm:grid-cols-3 text-text">
                      <div>Subtotal: Rs. {req.quote.subtotalInr}</div>
                      <div>
                        GST ({req.quote.gstRate}%): Rs. {req.quote.gstInr}
                      </div>
                      <div className="font-bold">Total: Rs. {req.quote.totalInr}</div>
                    </div>
                    {req.quote.notes && <p className="text-muted">{req.quote.notes}</p>}
                    {req.status === "quoted" && (
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={busyId === req.id}
                          onClick={() => handleAction(req.id, "accept_quote")}
                          data-testid="custom-accept-quote"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Accept quote
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === req.id}
                          onClick={() => handleAction(req.id, "decline_quote")}
                          data-testid="custom-decline-quote"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Decline
                        </Button>
                      </div>
                    )}
                    {req.status === "accepted" && (
                      <p className="text-success font-medium">
                        Quote accepted. Our team will reach out with manual payment details before
                        starting fabrication.
                      </p>
                    )}
                  </div>
                )}

                {isExpanded && (
                  <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2 text-xs">
                    <div className="space-y-2">
                      <h3 className="font-semibold text-text">Status Timeline</h3>
                      <ul className="space-y-1.5">
                        {(bundle?.events ?? []).map((ev) => (
                          <li
                            key={ev.id}
                            className="rounded-lg border border-border bg-bg px-3 py-2"
                          >
                            <div className="flex items-center justify-between font-medium text-text">
                              <span>{ev.status}</span>
                              <span className="text-[11px] text-muted">
                                {new Date(ev.createdAt).toLocaleString("en-IN")}
                              </span>
                            </div>
                            <p className="text-muted mt-0.5">{ev.note}</p>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2">
                      <h3 className="font-semibold text-text">Messages</h3>
                      <div className="max-h-48 overflow-y-auto space-y-1.5 rounded-lg border border-border bg-bg p-2.5">
                        {(bundle?.messages ?? []).length === 0 ? (
                          <p className="text-muted">No messages yet.</p>
                        ) : (
                          bundle!.messages.map((m) => (
                            <div key={m.id} className="rounded bg-surface px-2.5 py-1.5">
                              <span className="font-semibold text-primary">
                                {m.senderRole === "admin" ? "Team" : "You"}:
                              </span>{" "}
                              <span className="text-text">{m.text}</span>
                            </div>
                          ))
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Input
                          placeholder="Write a message to the team..."
                          value={msgText}
                          onChange={(e) => setMsgText(e.target.value)}
                          className="h-8 text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={busyId === req.id || !msgText.trim()}
                          onClick={() => handleSendMessage(req.id)}
                        >
                          Send
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
