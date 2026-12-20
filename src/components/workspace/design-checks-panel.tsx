"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, AlertTriangle, XCircle, Plus, Trash2, Zap } from "lucide-react";
import {
  runDesignChecks,
  type DesignCheckBomPart,
  type DesignCheckConnection,
} from "@/lib/workspace/rules";

export function DesignChecksPanel({
  projectId,
  bomParts,
  connections,
  onConnectionsChange,
}: {
  projectId: string;
  bomParts: DesignCheckBomPart[];
  connections: DesignCheckConnection[];
  onConnectionsChange: (next: DesignCheckConnection[]) => void;
}) {
  const [fromPart, setFromPart] = useState(bomParts[0]?.name ?? "");
  const [fromPin, setFromPin] = useState("");
  const [toPart, setToPart] = useState(bomParts[1]?.name ?? bomParts[0]?.name ?? "");
  const [toPin, setToPin] = useState("");
  const [role, setRole] = useState<DesignCheckConnection["role"]>("signal");
  const [railVoltage, setRailVoltage] = useState("");

  const report = useMemo(() => runDesignChecks(bomParts, connections), [bomParts, connections]);

  const handleAddConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromPart || !fromPin || !toPart || !toPin) return;
    const res = await fetch(`/api/workspace/projects/${projectId}/lifecycle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "connection",
        fromPart,
        fromPin,
        toPart,
        toPin,
        role,
        railVoltageV: railVoltage ? Number(railVoltage) : null,
      }),
    });
    const data = await res.json();
    if (res.ok && data.item) {
      onConnectionsChange([...connections, data.item]);
      setFromPin("");
      setToPin("");
    }
  };

  const handleDeleteConnection = async (itemId: string) => {
    const res = await fetch(`/api/workspace/projects/${projectId}/lifecycle`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "connection", itemId }),
    });
    if (res.ok) {
      onConnectionsChange(connections.filter((c) => c.id !== itemId));
    }
  };

  return (
    <div className="space-y-4">
      {/* Deterministic Rules Summary */}
      <section className="ws-panel p-4 space-y-3" data-testid="ws-design-checks-summary">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2">
              <Zap className="h-4 w-4" />
              Deterministic Design Checks
            </h3>
            <p className="text-[11px] text-[var(--ws-muted)]">
              Computed by the TypeScript rules engine from verified pin data and connections.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs ws-mono">
            <span className="ws-chip text-[var(--ws-ok)]">PASS: {report.counts.pass}</span>
            <span className="ws-chip text-[var(--ws-warn)]">WARN: {report.counts.warn}</span>
            <span className="ws-chip text-[var(--ws-danger)]">FAIL: {report.counts.fail}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs border-t border-[var(--ws-line)] pt-3">
          <div>
            <span className="text-[var(--ws-muted)] block">Typical Draw</span>
            <span className="ws-mono font-bold">{report.totals.typicalCurrentMa} mA</span>
          </div>
          <div>
            <span className="text-[var(--ws-muted)] block">Peak Draw</span>
            <span className="ws-mono font-bold">{report.totals.maxCurrentMa} mA</span>
          </div>
          <div>
            <span className="text-[var(--ws-muted)] block">Supply Rating</span>
            <span className="ws-mono font-bold">
              {report.totals.supplyMaxCurrentMa != null
                ? `${report.totals.supplyMaxCurrentMa} mA`
                : "Not set"}
            </span>
          </div>
          <div>
            <span className="text-[var(--ws-muted)] block">Est. Runtime</span>
            <span className="ws-mono font-bold">
              {report.totals.estimatedRuntimeHours != null
                ? `~${report.totals.estimatedRuntimeHours} h`
                : "—"}
            </span>
          </div>
        </div>
      </section>

      {/* Wiring Connections Editor */}
      <section className="ws-panel p-4 space-y-3">
        <h4 className="ws-display text-xs font-bold text-[var(--ws-gold)]">
          Wiring Connections ({connections.length})
        </h4>
        <form onSubmit={handleAddConnection} className="grid gap-2 sm:grid-cols-6">
          <input
            type="text"
            required
            placeholder="From part"
            value={fromPart}
            onChange={(e) => setFromPart(e.target.value)}
            data-testid="ws-conn-from-part"
            className="ws-input text-xs"
          />
          <input
            type="text"
            required
            placeholder="From pin (e.g. D5)"
            value={fromPin}
            onChange={(e) => setFromPin(e.target.value)}
            data-testid="ws-conn-from-pin"
            className="ws-input text-xs"
          />
          <input
            type="text"
            required
            placeholder="To part"
            value={toPart}
            onChange={(e) => setToPart(e.target.value)}
            data-testid="ws-conn-to-part"
            className="ws-input text-xs"
          />
          <input
            type="text"
            required
            placeholder="To pin (e.g. TRIG)"
            value={toPin}
            onChange={(e) => setToPin(e.target.value)}
            data-testid="ws-conn-to-pin"
            className="ws-input text-xs"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as DesignCheckConnection["role"])}
            data-testid="ws-conn-role"
            className="ws-input text-xs"
          >
            <option value="signal">Signal</option>
            <option value="power">Power</option>
            <option value="ground">Ground</option>
            <option value="i2c">I2C</option>
            <option value="spi">SPI</option>
            <option value="uart">UART</option>
            <option value="pwm">PWM</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              step="0.1"
              placeholder="V (opt)"
              value={railVoltage}
              onChange={(e) => setRailVoltage(e.target.value)}
              className="ws-input text-xs w-20"
            />
            <button type="submit" data-testid="ws-conn-add" className="ws-btn text-xs px-3">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>

        {connections.length > 0 && (
          <ul className="space-y-1.5 text-xs">
            {connections.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between border border-white/10 bg-black/25 px-3 py-1.5"
              >
                <span className="ws-mono">
                  {c.fromPart} [{c.fromPin}] &rarr; {c.toPart} [{c.toPin}] ({c.role}
                  {c.railVoltageV != null ? `, ${c.railVoltageV}V` : ""})
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteConnection(c.id)}
                  aria-label="Remove connection"
                  className="text-[var(--ws-muted)] hover:text-[var(--ws-danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Check Results */}
      <section className="space-y-2" data-testid="ws-design-checks-list">
        {report.results.length === 0 ? (
          <div className="ws-panel p-4 text-xs text-[var(--ws-muted)]">
            Add parts to your BOM and wiring connections to run design checks.
          </div>
        ) : (
          report.results.map((r) => (
            <article
              key={r.id}
              data-testid={`ws-check-${r.rule}`}
              className="ws-panel p-4 space-y-1.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-[var(--ws-text)]">
                  {r.status === "pass" && <CheckCircle2 className="h-4 w-4 text-[var(--ws-ok)]" />}
                  {r.status === "warn" && <AlertTriangle className="h-4 w-4 text-[var(--ws-warn)]" />}
                  {r.status === "fail" && <XCircle className="h-4 w-4 text-[var(--ws-danger)]" />}
                  <span>{r.title}</span>
                </div>
                <span className="ws-chip uppercase">{r.status}</span>
              </div>
              <p className="text-[var(--ws-muted)] leading-relaxed">{r.explanation}</p>
              {r.suggestedFix && (
                <p className="text-[var(--ws-gold)]">Suggested fix: {r.suggestedFix}</p>
              )}
              {r.assumptions && (
                <p className="text-[11px] text-[var(--ws-muted)] italic">
                  Assumptions: {r.assumptions}
                </p>
              )}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
