"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Focus, Sliders, TreePine, XCircle } from "lucide-react";
import {
  ARCHETYPES,
  runArchetypeDesignChecks,
  type ArchetypeId,
} from "@/lib/studio/archetypes";
import type { DesignSpec } from "@/lib/studio/spec-schema";
import {
  ASSEMBLY_GROUP_LABELS,
  buildAssemblyMetadata,
  shortenPartLabel,
  type AssemblyGroup,
} from "@/lib/studio/explode";

interface ArchetypeParamsPanelProps {
  archetypeId: ArchetypeId;
  params: Record<string, number>;
  spec: DesignSpec;
  onChangeParam: (key: string, value: number, label: string, prevValue: number, unit: string) => void;
  onSelectArchetype?: (id: ArchetypeId) => void;
}

export function ArchetypeParamsPanel({
  archetypeId,
  params,
  spec,
  onChangeParam,
  onSelectArchetype,
}: ArchetypeParamsPanelProps) {
  const def = ARCHETYPES[archetypeId];
  const [motorThrustG, setMotorThrustG] = useState<string>("");

  const { checks, mass } = useMemo(() => {
    const t = Number(motorThrustG);
    return runArchetypeDesignChecks(spec, archetypeId, Number.isFinite(t) && t > 0 ? t : null);
  }, [spec, archetypeId, motorThrustG]);

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-surface p-4 text-xs" data-testid="studio-params-panel">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 font-semibold">
          <Sliders className="h-3.5 w-3.5" />
          Parameters
        </div>
        {onSelectArchetype && (
          <select
            aria-label="Archetype template"
            data-testid="studio-archetype-select"
            value={archetypeId}
            onChange={(e) => onSelectArchetype(e.target.value as ArchetypeId)}
            className="rounded-full border border-border bg-background px-2 py-0.5 text-[11px]"
          >
            {Object.values(ARCHETYPES).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <p className="text-[11px] text-muted">
        Adjusting sliders updates the 3D model, 2D drawing, and checks instantly with zero AI calls.
      </p>

      <div className="space-y-3">
        {def.params.map((pd) => {
          const val = params[pd.key] ?? pd.defaultValue;
          return (
            <label key={pd.key} className="block space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-muted">{pd.label}</span>
                <span className="font-mono text-[11px] font-medium">
                  {val} {pd.unit}
                </span>
              </div>
              <input
                type="range"
                data-testid={`studio-param-${pd.key}`}
                min={pd.min}
                max={pd.max}
                step={pd.step}
                value={val}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  onChangeParam(pd.key, next, pd.label, val, pd.unit);
                }}
                className="w-full"
              />
            </label>
          );
        })}
      </div>

      {archetypeId === "quadcopter" && (
        <label className="block space-y-1 border-t border-border pt-3">
          <div className="flex items-center justify-between">
            <span className="text-muted">Motor thrust (optional, per motor)</span>
            <span className="font-mono text-[11px] text-muted">g</span>
          </div>
          <input
            type="number"
            data-testid="studio-param-motor-thrust"
            min={0}
            max={10000}
            placeholder="e.g. 600"
            value={motorThrustG}
            onChange={(e) => setMotorThrustG(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-[11px]"
          />
          {mass.thrustToWeightRatio !== null && (
            <div className="text-[11px] text-muted">
              Estimated T/W ratio: <strong className="text-foreground">{mass.thrustToWeightRatio}:1</strong> (estimate, unverified)
            </div>
          )}
        </label>
      )}

      {/* Design checks */}
      <div className="space-y-1.5 border-t border-border pt-3" data-testid="studio-design-checks">
        <div className="font-semibold text-muted">Design checks</div>
        {checks.map((c) => (
          <div key={c.id} className="flex items-start gap-2 rounded-xl border border-border bg-background/60 p-2 text-[11px]">
            {c.status === "pass" ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-400" />
            ) : c.status === "warn" ? (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            ) : (
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
            )}
            <div>
              <div className="font-medium text-foreground">{c.label}</div>
              <div className="text-muted">{c.detail}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface AssemblyTreePanelProps {
  spec: DesignSpec;
  selectedPartId: string | null;
  hiddenPartIds: Set<string>;
  isolatedPartId: string | null;
  onSelectPart: (id: string) => void;
  onToggleHide: (id: string) => void;
  onSetHiddenPartIds?: (ids: string[]) => void;
  onToggleIsolate: (id: string) => void;
  onShowAll?: () => void;
}

export function AssemblyTreePanel({
  spec,
  selectedPartId,
  hiddenPartIds,
  isolatedPartId,
  onSelectPart,
  onToggleHide,
  onSetHiddenPartIds,
  onToggleIsolate,
  onShowAll,
}: AssemblyTreePanelProps) {
  const groupedParts = useMemo(() => {
    const meta = buildAssemblyMetadata(spec);
    const groups = new Map<AssemblyGroup, typeof spec.parts>();
    for (const part of spec.parts) {
      const group = meta.get(part.id)?.group ?? "frame";
      const list = groups.get(group) ?? [];
      list.push(part);
      groups.set(group, list);
    }
    return Array.from(groups.entries());
  }, [spec]);

  const toggleGroupVisibility = (partIds: string[], allHidden: boolean) => {
    if (onSetHiddenPartIds) {
      const next = new Set(hiddenPartIds);
      for (const id of partIds) {
        if (allHidden) next.delete(id);
        else next.add(id);
      }
      onSetHiddenPartIds(Array.from(next));
      return;
    }
    for (const id of partIds) {
      const isHidden = hiddenPartIds.has(id);
      if (allHidden ? isHidden : !isHidden) onToggleHide(id);
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-surface p-3 text-xs" data-testid="studio-assembly-tree">
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <TreePine className="h-3.5 w-3.5" />
          Assembly tree ({spec.parts.length})
        </span>
        {(isolatedPartId || hiddenPartIds.size > 0) && (
          <button
            type="button"
            data-testid="studio-tree-clear-isolate"
            onClick={() => {
              if (onShowAll) onShowAll();
              else if (isolatedPartId) onToggleIsolate(isolatedPartId);
            }}
            className="text-[11px] text-primary hover:underline"
          >
            Show all
          </button>
        )}
      </div>
      <div className="max-h-[420px] space-y-2 overflow-auto pr-0.5">
        {groupedParts.map(([group, parts]) => {
          const groupIds = parts.map((p) => p.id);
          const hiddenCount = groupIds.filter((id) => hiddenPartIds.has(id)).length;
          const allHidden = hiddenCount === groupIds.length;
          const label = ASSEMBLY_GROUP_LABELS[group] ?? group;
          return (
            <div key={group} className="space-y-0.5" data-testid={`studio-tree-group-${group}`}>
              <div className="flex items-center justify-between rounded-lg bg-background/60 px-2 py-1 text-[11px] font-semibold text-muted">
                <span className="truncate">
                  {label} <span className="font-mono text-[10px]">({parts.length - hiddenCount}/{parts.length})</span>
                </span>
                <button
                  type="button"
                  aria-label={allHidden ? `Show ${label} group` : `Hide ${label} group`}
                  data-testid={`studio-tree-group-hide-${group}`}
                  onClick={() => toggleGroupVisibility(groupIds, allHidden)}
                  className="rounded p-0.5 text-muted hover:text-foreground"
                >
                  {allHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                </button>
              </div>
              <ul className="space-y-0.5 pl-1">
                {parts.map((part) => {
                  const isHidden = hiddenPartIds.has(part.id);
                  const isIso = isolatedPartId === part.id;
                  const isSel = selectedPartId === part.id;
                  const shortName = shortenPartLabel(part.label);
                  return (
                    <li
                      key={part.id}
                      data-testid={`studio-tree-item-${part.id}`}
                      className={`flex items-center justify-between gap-1 rounded-xl border px-2 py-1 ${
                        isSel ? "border-primary bg-primary/10" : "border-transparent hover:bg-muted/10"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectPart(part.id)}
                        title={part.label}
                        className={`flex-1 truncate text-left ${isHidden ? "text-muted line-through" : "text-foreground"}`}
                      >
                        <span className="font-medium">{shortName}</span>
                        <span className="ml-1.5 text-[10px] text-muted">{part.role}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={isHidden ? `Show ${part.label}` : `Hide ${part.label}`}
                        data-testid={`studio-tree-hide-${part.id}`}
                        onClick={() => onToggleHide(part.id)}
                        className="rounded p-1 text-muted hover:text-foreground"
                      >
                        {isHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        aria-label={isIso ? `Un-isolate ${part.label}` : `Isolate ${part.label}`}
                        data-testid={`studio-tree-isolate-${part.id}`}
                        onClick={() => onToggleIsolate(part.id)}
                        className={`rounded p-1 ${isIso ? "text-primary" : "text-muted hover:text-foreground"}`}
                      >
                        <Focus className="h-3 w-3" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
