"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Cable, CheckCircle2, ChevronDown, ChevronRight, Download, ShieldAlert } from "lucide-react";
import type { DesignSpec } from "@/lib/studio/spec-schema";
import { buildWiringDiagramSvg, type CheckedNetlist, type NetlistWire } from "@/lib/studio/electronics";

interface WiringPanelProps {
  spec: DesignSpec;
  netlist: CheckedNetlist;
  selectedWireId: string | null;
  onSelectWire: (wire: NetlistWire | null) => void;
  defaultOpen?: boolean;
}

export function WiringPanel({
  spec,
  netlist,
  selectedWireId,
  onSelectWire,
  defaultOpen = false,
}: WiringPanelProps) {
  const [open, setOpen] = useState(defaultOpen);
  const svg = useMemo(() => buildWiringDiagramSvg(spec, netlist), [spec, netlist]);
  const fileBase = spec.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "wiring";

  const handleDownloadSvg = () => {
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${fileBase}-wiring.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };

  const handleDownloadPng = () => {
    const img = new Image();
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width * 2;
      canvas.height = img.height * 2;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(2, 2);
        ctx.drawImage(img, 0, 0);
        const a = document.createElement("a");
        a.href = canvas.toDataURL("image/png");
        a.download = `${fileBase}-wiring.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div
      data-testid="studio-wiring-panel"
      className="rounded-2xl border border-border bg-surface text-xs overflow-hidden"
    >
      <button
        type="button"
        data-testid="studio-wiring-toggle"
        data-feature-id="studio.3d.wiring-diagram"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-muted/10"
      >
        <div className="flex items-center gap-2 font-semibold">
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          <Cable className="h-3.5 w-3.5 text-primary" />
          <span>Wiring &amp; Netlist</span>
          <span className="rounded-full border border-border px-2 py-0.5 font-mono text-[10px] font-normal text-muted">
            {netlist.electronicPartIds.length} parts · {netlist.wires.length} wires
          </span>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
            netlist.ok
              ? "bg-green-500/15 text-green-300"
              : "bg-amber-500/15 text-amber-300"
          }`}
        >
          {netlist.ok ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
          {netlist.ok ? "Checks pass" : `${netlist.issues.filter((i) => i.severity === "block").length} block`}
        </span>
      </button>

      {open && (
        <div className="space-y-4 border-t border-border p-4">
          {netlist.safetyNotes.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-200 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="h-3.5 w-3.5" /> Battery &amp; wiring safety
              </div>
              <ul className="list-disc pl-4 space-y-0.5">
                {netlist.safetyNotes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          )}

          {netlist.issues.length > 0 && (
            <div className="space-y-1">
              {netlist.issues.map((issue) => (
                <div
                  key={issue.id}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                    issue.severity === "block"
                      ? "border-red-500/30 bg-red-500/10 text-red-300"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-200"
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>{issue.message}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-muted">2D Wiring Diagram</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                data-testid="studio-wiring-export-svg"
                onClick={handleDownloadSvg}
                className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] hover:bg-muted/10"
              >
                <Download className="h-3 w-3" /> SVG
              </button>
              <button
                type="button"
                data-testid="studio-wiring-export-png"
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] hover:bg-muted/10"
              >
                <Download className="h-3 w-3" /> PNG
              </button>
            </div>
          </div>

          <div
            className="overflow-auto rounded-xl border border-border bg-background p-2 [&>svg]:h-auto [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: svg }}
          />

          <div className="space-y-1.5">
            <div className="font-semibold text-muted">Connections ({netlist.wires.length})</div>
            <div className="max-h-56 overflow-auto rounded-xl border border-border">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-background/80 text-muted sticky top-0">
                  <tr>
                    <th className="px-2.5 py-1.5">Connection</th>
                    <th className="px-2.5 py-1.5">Signal</th>
                    <th className="px-2.5 py-1.5">Voltage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {netlist.wires.map((w) => {
                    const active = selectedWireId === w.id;
                    return (
                      <tr
                        key={w.id}
                        data-testid={`studio-wire-row-${w.id}`}
                        onClick={() => onSelectWire(active ? null : w)}
                        className={`cursor-pointer transition-colors ${
                          active ? "bg-primary/15 text-foreground" : "hover:bg-muted/10"
                        }`}
                      >
                        <td className="px-2.5 py-1.5 font-mono">
                          <span
                            className="mr-2 inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: w.signalType === "ground" ? "#94a3b8" : w.colorHex }}
                          />
                          {w.label}
                        </td>
                        <td className="px-2.5 py-1.5 capitalize text-muted">{w.signalType}</td>
                        <td className="px-2.5 py-1.5 font-mono text-muted">{w.voltageV} V</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
