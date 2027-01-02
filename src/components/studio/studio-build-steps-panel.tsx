"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Box,
  Cable,
  CheckCircle2,
  Circle,
  Cpu,
  ExternalLink,
  Printer,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import type { DesignSpec } from "@/lib/studio/spec-schema";
import { getEstimatedMassG } from "@/lib/studio/parts/drone-and-robot-pack";

interface BuildStage {
  id: string;
  title: string;
  hint: string;
  Icon: typeof Wrench;
  items: Array<{ id: string; text: string; meta?: string }>;
}

interface StudioBuildStepsPanelProps {
  spec: DesignSpec;
}

/**
 * Deterministic 5-stage interactive assembly checklist generated directly from the DesignSpec,
 * paired with deep links into InnovativeyoU's specialized engineering tools.
 */
export function StudioBuildStepsPanel({ spec }: StudioBuildStepsPanelProps) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());

  const stages = useMemo<BuildStage[]>(() => {
    const struct = spec.parts.filter((p) => p.role === "structure");
    const acts = spec.parts.filter((p) => p.role === "actuator");
    const elec = spec.parts.filter(
      (p) => p.role === "controller" || p.role === "driver" || p.role === "sensor" || p.role === "prototype"
    );
    const power = spec.parts.filter((p) => p.role === "power");
    const wires = spec.connections.filter((c) => c.type === "wire" || c.type === "solder");

    const list: BuildStage[] = [];
    if (struct.length > 0) {
      list.push({
        id: "frame",
        title: "1. Frame & Mechanical Structure",
        hint: "Prepare chassis plates, mounts, and enclosures first.",
        Icon: Wrench,
        items: struct.map((p) => ({
          id: `st-${p.id}`,
          text: `Mount ${p.label}`,
          meta: `≈ ${Math.round(p.size[0])}×${Math.round(p.size[1])}×${Math.round(p.size[2])} mm`,
        })),
      });
    }
    if (acts.length > 0) {
      list.push({
        id: "actuators",
        title: "2. Motors, Servos & Drive",
        hint: "Check clearances and free movement before tightening fasteners.",
        Icon: Box,
        items: acts.map((p) => ({
          id: `act-${p.id}`,
          text: `Install ${p.label}`,
          meta: `≈ ${getEstimatedMassG(p.libraryKey)} g`,
        })),
      });
    }
    if (elec.length > 0) {
      list.push({
        id: "electronics",
        title: "3. Controllers & Sensors",
        hint: "Seat standoffs carefully and verify sensor facing directions.",
        Icon: Cpu,
        items: elec.map((p) => ({
          id: `el-${p.id}`,
          text: `Secure ${p.label}`,
          meta: p.notes || p.role,
        })),
      });
    }
    if (wires.length > 0) {
      const nameById = new Map(spec.parts.map((p) => [p.id, p.label]));
      list.push({
        id: "wiring",
        title: "4. Wiring & Connections",
        hint: "Verify polarity twice before applying power.",
        Icon: Cable,
        items: wires.map((c, idx) => ({
          id: `w-${idx}`,
          text: `Connect ${nameById.get(c.from) ?? c.from} → ${nameById.get(c.to) ?? c.to}`,
          meta: c.note || c.type,
        })),
      });
    }
    list.push({
      id: "checks",
      title: "5. Power & Pre-flight Checks",
      hint: "Always test with current-limited power or props removed first.",
      Icon: ShieldCheck,
      items: [
        ...power.map((p) => ({
          id: `pw-${p.id}`,
          text: `Verify polarity & mount ${p.label}`,
          meta: `≈ ${getEstimatedMassG(p.libraryKey)} g`,
        })),
        { id: "chk-short", text: "Continuity-check VCC to GND for shorts before power-on", meta: "Safety" },
        { id: "chk-smoke", text: "Confirm MCU boots cleanly and idle current stays normal", meta: "Bench test" },
      ],
    });
    return list;
  }, [spec]);

  const totalItems = stages.reduce((acc, s) => acc + s.items.length, 0);
  const doneCount = checked.size;
  const pct = totalItems > 0 ? Math.round((doneCount / totalItems) * 100) : 0;

  const toggle = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-4" data-testid="studio-build-steps-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-foreground">Build &amp; Assembly Steps</h3>
          <p className="text-xs text-muted">
            Interactive concept checklist generated from {spec.parts.length} parts &amp; {spec.connections.length} connections.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-28 overflow-hidden rounded-full bg-surface-2 h-2">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
          <span className="font-mono text-xs text-muted">
            {doneCount}/{totalItems} ({pct}%)
          </span>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {stages.map((st) => {
          const Icon = st.Icon;
          return (
            <div key={st.id} className="space-y-2.5 rounded-2xl border border-border bg-surface p-4">
              <div className="flex items-start gap-2.5">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-foreground">{st.title}</div>
                  <div className="text-[11px] text-muted">{st.hint}</div>
                </div>
              </div>
              <ul className="space-y-1.5">
                {st.items.map((item) => {
                  const isDone = checked.has(item.id);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => toggle(item.id)}
                        className={`flex w-full items-start gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                          isDone
                            ? "border-emerald-500/35 bg-emerald-500/10 text-muted line-through"
                            : "border-border/70 bg-background/50 text-foreground hover:border-primary/50"
                        }`}
                      >
                        {isDone ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                        )}
                        <span className="flex-1 min-w-0">
                          <span className="block">{item.text}</span>
                          {item.meta && (
                            <span className="block font-mono text-[10px] text-muted no-underline">
                              {item.meta}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>

      {/* Seamless deep links into companion workbench tools */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface p-3 text-xs">
        <span className="px-1 font-medium text-muted">Continue in:</span>
        <Link
          href="/workspace/tools/pcb-viewer"
          className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1.5 font-medium hover:border-primary/60"
        >
          <Cpu className="h-3 w-3 text-primary" /> PCB Studio <ExternalLink className="h-3 w-3 opacity-60" />
        </Link>
        <Link
          href="/workspace/tools/circuit-sim"
          className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1.5 font-medium hover:border-primary/60"
        >
          <Cable className="h-3 w-3 text-primary" /> Circuit Simulator <ExternalLink className="h-3 w-3 opacity-60" />
        </Link>
        <Link
          href="/workspace/tools/print-prep"
          className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1.5 font-medium hover:border-primary/60"
        >
          <Printer className="h-3 w-3 text-primary" /> Print Prep <ExternalLink className="h-3 w-3 opacity-60" />
        </Link>
        <Link
          href="/workspace/tools/arm-lab"
          className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1.5 font-medium hover:border-primary/60"
        >
          <Wrench className="h-3 w-3 text-primary" /> Arm Lab <ExternalLink className="h-3 w-3 opacity-60" />
        </Link>
      </div>
    </div>
  );
}
