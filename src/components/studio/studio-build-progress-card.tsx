"use client";

import { CheckCircle2, Cpu, Layers, Loader2, ShieldCheck, Cable } from "lucide-react";

const STAGES = [
  { id: "parts", label: "Parts", detail: "Selecting modules & sizes", Icon: Cpu },
  { id: "wiring", label: "Wiring", detail: "Mapping pins & power rails", Icon: Cable },
  { id: "checks", label: "Checks", detail: "Verifying layout & bounds", Icon: ShieldCheck },
  { id: "build", label: "Build", detail: "Preparing 3D & CAD sheet", Icon: Layers },
] as const;

interface StudioBuildProgressCardProps {
  stageIdx: number;
  ideaLabel: string;
  customMessage?: string | null;
}

/**
 * 4-stage visual build progress card shown while Concept Studio generates a spec.
 */
export function StudioBuildProgressCard({
  stageIdx,
  ideaLabel,
  customMessage,
}: StudioBuildProgressCardProps) {
  const clamped = Math.max(0, Math.min(STAGES.length - 1, stageIdx));
  const pct = Math.round(((clamped + 0.55) / STAGES.length) * 100);
  const title = customMessage ?? STAGES[clamped]?.detail ?? "Building concept…";

  return (
    <div
      data-testid="studio-build-progress-card"
      className="space-y-4 rounded-2xl border border-primary/30 bg-background/80 p-4 backdrop-blur"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-foreground">{title}</div>
            {ideaLabel && (
              <div className="truncate text-[11px] text-muted">{ideaLabel}</div>
            )}
          </div>
        </div>
        <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 font-mono text-[11px] text-muted">
          Step {clamped + 1} / {STAGES.length}
        </span>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
        <div
          className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STAGES.map((st, idx) => {
          const done = idx < clamped;
          const active = idx === clamped;
          const Icon = st.Icon;
          return (
            <div
              key={st.id}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                done
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : active
                    ? "border-primary/60 bg-primary/10 text-foreground"
                    : "border-border/70 bg-surface/50 text-muted"
              }`}
            >
              {done ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              ) : (
                <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? "text-primary" : "text-muted"}`} />
              )}
              <span className="font-medium">{st.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
