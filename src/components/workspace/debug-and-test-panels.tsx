"use client";

import { useMemo, useState } from "react";
import { Bug, CheckCircle2, ClipboardCheck, Plus, Trash2, XCircle } from "lucide-react";
import {
  DEBUG_SYMPTOM_FLOWS,
  derivePossibleCauses,
  type DebugSymptomId,
} from "@/lib/workspace/debug-flows";
import {
  runDesignChecks,
  type DesignCheckBomPart,
  type DesignCheckConnection,
} from "@/lib/workspace/rules";

export interface ProjectTestRow {
  id: string;
  name: string;
  target: string;
  measured: string;
  versionLabel: string;
  status: "pending" | "pass" | "fail";
}

export function DebugAssistantPanel({
  projectId,
  bomParts,
  connections,
}: {
  projectId: string;
  bomParts: DesignCheckBomPart[];
  connections: DesignCheckConnection[];
}) {
  const [symptom, setSymptom] = useState<DebugSymptomId>("random_resets");
  const [answers, setAnswers] = useState<Record<string, "yes" | "no">>({});
  const [logCount, setLogCount] = useState(0);

  const flow = DEBUG_SYMPTOM_FLOWS.find((f) => f.id === symptom) ?? DEBUG_SYMPTOM_FLOWS[0]!;
  const possibleCauses = useMemo(() => {
    const report = runDesignChecks(bomParts, connections);
    return derivePossibleCauses(symptom, report);
  }, [bomParts, connections, symptom]);

  const recordAnswer = async (stepId: string, answer: "yes" | "no") => {
    setAnswers((prev) => ({ ...prev, [stepId]: answer }));
    const res = await fetch(`/api/workspace/projects/${projectId}/lifecycle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "debug_log",
        symptom: flow.label,
        stepId,
        answer,
      }),
    });
    if (res.ok) setLogCount((c) => c + 1);
  };

  return (
    <div className="space-y-4">
      <section className="ws-panel p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2">
            <Bug className="h-4 w-4" />
            Guided Debug Assistant
          </h3>
          <span className="ws-mono text-[11px] text-[var(--ws-muted)]">
            Logged checks: {logCount}
          </span>
        </div>

        <select
          value={symptom}
          onChange={(e) => {
            setSymptom(e.target.value as DebugSymptomId);
            setAnswers({});
          }}
          data-testid="ws-debug-symptom"
          aria-label="Select symptom"
          className="ws-input text-xs max-w-md"
        >
          {DEBUG_SYMPTOM_FLOWS.map((f) => (
            <option key={f.id} value={f.id}>
              Symptom: {f.label}
            </option>
          ))}
        </select>

        {possibleCauses.length > 0 && (
          <div className="border border-[var(--ws-line)] bg-[var(--ws-gold-soft)] p-3 space-y-1">
            <p className="ws-display font-bold text-[var(--ws-gold)]">
              Possible causes (from your project data)
            </p>
            {possibleCauses.map((c, idx) => (
              <p key={idx} className="text-[var(--ws-text)]">
                • {c}
              </p>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        {flow.steps.map((step) => {
          const ans = answers[step.id];
          return (
            <article key={step.id} className="ws-panel p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="ws-chip">{step.phase}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    data-testid={`ws-debug-yes-${step.id}`}
                    onClick={() => recordAnswer(step.id, "yes")}
                    className={`ws-btn text-[11px] px-3 py-1 ${ans === "yes" ? "" : "ws-btn--ghost"}`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    data-testid={`ws-debug-no-${step.id}`}
                    onClick={() => recordAnswer(step.id, "no")}
                    className={`ws-btn text-[11px] px-3 py-1 ${ans === "no" ? "" : "ws-btn--ghost"}`}
                  >
                    No
                  </button>
                </div>
              </div>
              <p className="text-[var(--ws-text)] font-medium">{step.prompt}</p>
              {ans && (
                <p className="text-[var(--ws-gold)]">
                  Guidance: {ans === "yes" ? step.ifYes : step.ifNo}
                </p>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}

const RELIABILITY_ITEMS = [
  "24-hour continuous endurance run",
  "Drop / vibration mechanical check",
  "Thermal / temperature check under peak load",
  "Low-battery cutoff / brownout behaviour",
];

export function TestPlanPanel({
  projectId,
  tests,
  onTestsChange,
}: {
  projectId: string;
  tests: ProjectTestRow[];
  onTestsChange: (next: ProjectTestRow[]) => void;
}) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [measured, setMeasured] = useState("");
  const [versionLabel, setVersionLabel] = useState("v1.0");
  const [status, setStatus] = useState<ProjectTestRow["status"]>("pending");
  const [reliabilityDone, setReliabilityDone] = useState<Record<string, boolean>>({});
  const [userTestingNotes, setUserTestingNotes] = useState("");

  const addTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/workspace/projects/${projectId}/lifecycle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "test",
        name,
        target,
        measured,
        versionLabel,
        status,
      }),
    });
    const data = await res.json();
    if (res.ok && data.item) {
      onTestsChange([data.item, ...tests]);
      setName("");
      setTarget("");
      setMeasured("");
    }
  };

  const deleteTest = async (itemId: string) => {
    const res = await fetch(`/api/workspace/projects/${projectId}/lifecycle`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "test", itemId }),
    });
    if (res.ok) onTestsChange(tests.filter((t) => t.id !== itemId));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <section className="lg:col-span-7 ws-panel p-4 space-y-3 text-xs">
        <h3 className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4" />
          Pass/Fail Test Plan
        </h3>
        <form onSubmit={addTest} className="grid gap-2 sm:grid-cols-3">
          <input
            type="text"
            required
            placeholder="Test name (e.g. Idle current)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            data-testid="ws-test-name"
            className="ws-input text-xs"
          />
          <input
            type="text"
            required
            placeholder="Target (e.g. < 50 mA)"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            data-testid="ws-test-target"
            className="ws-input text-xs"
          />
          <input
            type="text"
            placeholder="Measured (e.g. 42 mA)"
            value={measured}
            onChange={(e) => setMeasured(e.target.value)}
            data-testid="ws-test-measured"
            className="ws-input text-xs"
          />
          <input
            type="text"
            placeholder="Version (v1.0)"
            value={versionLabel}
            onChange={(e) => setVersionLabel(e.target.value)}
            className="ws-input text-xs"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as ProjectTestRow["status"])}
            data-testid="ws-test-status"
            className="ws-input text-xs"
          >
            <option value="pending">Pending</option>
            <option value="pass">Pass</option>
            <option value="fail">Fail</option>
          </select>
          <button type="submit" data-testid="ws-test-add" className="ws-btn text-xs">
            <Plus className="h-3.5 w-3.5" />
            Log Test
          </button>
        </form>

        {tests.length === 0 ? (
          <p className="text-[var(--ws-muted)]">No tests logged yet.</p>
        ) : (
          <ul className="space-y-2">
            {tests.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between border border-white/10 bg-black/25 px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  {t.status === "pass" && <CheckCircle2 className="h-3.5 w-3.5 text-[var(--ws-ok)]" />}
                  {t.status === "fail" && <XCircle className="h-3.5 w-3.5 text-[var(--ws-danger)]" />}
                  <div>
                    <span className="font-medium text-[var(--ws-text)]">{t.name}</span>
                    <span className="ws-mono block text-[10px] text-[var(--ws-muted)]">
                      Target: {t.target} | Measured: {t.measured || "—"} | {t.versionLabel}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteTest(t.id)}
                  aria-label="Delete test"
                  className="text-[var(--ws-muted)] hover:text-[var(--ws-danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="lg:col-span-5 ws-panel p-4 space-y-3 text-xs">
        <h3 className="ws-display text-sm font-bold text-[var(--ws-gold)]">
          Reliability &amp; User Testing
        </h3>
        <div className="space-y-2">
          {RELIABILITY_ITEMS.map((item) => (
            <label key={item} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(reliabilityDone[item])}
                onChange={() =>
                  setReliabilityDone((prev) => ({ ...prev, [item]: !prev[item] }))
                }
              />
              <span className={reliabilityDone[item] ? "line-through text-[var(--ws-muted)]" : ""}>
                {item}
              </span>
            </label>
          ))}
        </div>
        <textarea
          rows={4}
          value={userTestingNotes}
          onChange={(e) => setUserTestingNotes(e.target.value)}
          placeholder="Record real-world user testing observations..."
          className="ws-input text-xs"
        />
      </section>
    </div>
  );
}
