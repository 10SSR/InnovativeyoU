"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  Circle,
  SkipForward,
  AlertTriangle,
  GitCompare,
  Plus,
  Trash2,
  BookOpen,
} from "lucide-react";
import type { ProjectStage, StageStatus } from "@/lib/workspace/stages";
import {
  diffVersions,
  type ProjectVersionSnapshot,
} from "@/lib/workspace/versions";

export interface RequirementRow {
  id: string;
  category: string;
  label: string;
  targetValue: string;
  unit: string;
  notes: string;
}

export interface RiskRow {
  id: string;
  title: string;
  likelihood: "low" | "medium" | "high";
  impact: "low" | "medium" | "high";
  mitigation: string;
  pocPlan: string;
  status: string;
}

export interface LessonRow {
  id: string;
  title: string;
  whatHappened: string;
  nextTime: string;
  tags: string[];
  createdAt: string;
}

export function LifecycleStagesPanel({
  projectId,
  stages,
  onStagesChange,
  onSavingStatus,
}: {
  projectId: string;
  stages: ProjectStage[];
  onStagesChange: (next: ProjectStage[]) => void;
  onSavingStatus: (s: string) => void;
}) {
  const [activeId, setActiveId] = useState<string>(stages[0]?.id ?? "stage-1");
  const [skipReasonDraft, setSkipReasonDraft] = useState("");
  const [showSkipBox, setShowSkipBox] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const noteTimerRef = useRef<number | null>(null);

  const activeStage = stages.find((s) => s.id === activeId) ?? stages[0];
  const completedCount = stages.filter((s) => s.status === "done" || s.status === "skipped").length;

  const patchStage = async (
    stageId: string,
    payload: {
      status?: StageStatus;
      skipReason?: string | null;
      notes?: string;
      checklist?: ProjectStage["checklist"];
    }
  ) => {
    setErrorMsg(null);
    onSavingStatus("Saving...");
    try {
      const res = await fetch(`/api/workspace/projects/${projectId}/lifecycle`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "stage", stageId, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save stage");
      onSavingStatus("Saved");
    } catch (err) {
      onSavingStatus("Offline / error");
      setErrorMsg(err instanceof Error ? err.message : "Could not save stage");
    }
  };

  const updateLocalStage = (stageId: string, patch: Partial<ProjectStage>) => {
    onStagesChange(stages.map((s) => (s.id === stageId ? { ...s, ...patch } : s)));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="lg:col-span-5 ws-panel p-4 space-y-2 max-h-[640px] overflow-y-auto">
        <div className="flex items-center justify-between mb-2">
          <h3 className="ws-display text-sm font-bold text-[var(--ws-gold)]">
            20-Stage Lifecycle
          </h3>
          <span className="ws-mono text-xs text-[var(--ws-muted)]">
            {completedCount}/{stages.length}
          </span>
        </div>
        {stages.map((s) => {
          const isSelected = s.id === activeStage?.id;
          return (
            <button
              key={s.id}
              type="button"
              data-testid={`ws-stage-btn-${s.order}`}
              onClick={() => {
                setActiveId(s.id);
                setShowSkipBox(false);
                setErrorMsg(null);
              }}
              className={`w-full text-left px-3 py-2 border text-xs flex items-center justify-between gap-2 transition-colors ${
                isSelected
                  ? "border-[var(--ws-gold)] bg-[var(--ws-gold-soft)]"
                  : "border-white/10 bg-black/25 hover:border-[var(--ws-line)]"
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                {s.status === "done" ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--ws-ok)] shrink-0" />
                ) : s.status === "skipped" ? (
                  <SkipForward className="h-3.5 w-3.5 text-[var(--ws-warn)] shrink-0" />
                ) : (
                  <Circle className="h-3.5 w-3.5 text-[var(--ws-muted)] shrink-0" />
                )}
                <span className="ws-mono text-[10px] text-[var(--ws-muted)]">{s.order}.</span>
                <span className="truncate text-[var(--ws-text)]">{s.title}</span>
              </span>
              <span className="ws-mono text-[10px] uppercase text-[var(--ws-muted)] shrink-0">
                {s.status.replace("_", " ")}
              </span>
            </button>
          );
        })}
      </div>

      {activeStage && (
        <div className="lg:col-span-7 ws-panel p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="ws-chip">STAGE {activeStage.order} / 20</span>
              <h3 className="ws-display mt-2 text-lg font-bold text-[var(--ws-text)]">
                {activeStage.title}
              </h3>
              <p className="text-xs text-[var(--ws-muted)] mt-1">{activeStage.description}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="ws-stage-mark-done"
                onClick={() => {
                  updateLocalStage(activeStage.id, { status: "done", skipReason: null });
                  void patchStage(activeStage.id, { status: "done", skipReason: null });
                }}
                className="ws-btn text-xs"
              >
                Mark Done
              </button>
              <button
                type="button"
                data-testid="ws-stage-skip-toggle"
                onClick={() => setShowSkipBox((v) => !v)}
                className="ws-btn ws-btn--ghost text-xs"
              >
                Skip Stage
              </button>
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-[var(--ws-danger)]" role="alert">
              {errorMsg}
            </p>
          )}

          {showSkipBox && (
            <div className="border border-[var(--ws-line)] bg-black/30 p-3 space-y-2">
              <label className="block text-xs text-[var(--ws-text)]">
                Reason for skipping stage {activeStage.order}
              </label>
              <input
                type="text"
                value={skipReasonDraft}
                onChange={(e) => setSkipReasonDraft(e.target.value)}
                placeholder="e.g. Using off-the-shelf dev board instead of custom PCB"
                data-testid="ws-stage-skip-reason"
                className="ws-input text-xs"
              />
              <button
                type="button"
                data-testid="ws-stage-skip-confirm"
                onClick={() => {
                  if (skipReasonDraft.trim().length < 2) {
                    setErrorMsg("Enter a short reason before skipping.");
                    return;
                  }
                  const reason = skipReasonDraft.trim();
                  updateLocalStage(activeStage.id, { status: "skipped", skipReason: reason });
                  void patchStage(activeStage.id, { status: "skipped", skipReason: reason });
                  setShowSkipBox(false);
                  setSkipReasonDraft("");
                }}
                className="ws-btn text-xs"
              >
                Confirm Skip
              </button>
            </div>
          )}

          {activeStage.status === "skipped" && activeStage.skipReason && (
            <p className="text-xs text-[var(--ws-warn)]">
              Skipped: {activeStage.skipReason}
            </p>
          )}

          <div className="space-y-2">
            <h4 className="ws-display text-xs font-bold text-[var(--ws-gold)]">Stage Checklist</h4>
            {activeStage.checklist.map((item) => (
              <label
                key={item.id}
                className="flex items-center gap-2.5 text-xs text-[var(--ws-text)] cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={item.done}
                  data-testid={`ws-stage-check-${item.id}`}
                  onChange={() => {
                    const nextChecklist = activeStage.checklist.map((c) =>
                      c.id === item.id ? { ...c, done: !c.done } : c
                    );
                    updateLocalStage(activeStage.id, { checklist: nextChecklist });
                    void patchStage(activeStage.id, { checklist: nextChecklist });
                  }}
                />
                <span className={item.done ? "line-through text-[var(--ws-muted)]" : ""}>
                  {item.label}
                </span>
              </label>
            ))}
          </div>

          <div>
            <label
              htmlFor={`stage-notes-${activeStage.id}`}
              className="ws-display block text-xs font-bold text-[var(--ws-gold)] mb-1.5"
            >
              Stage Notes (autosaves)
            </label>
            <textarea
              id={`stage-notes-${activeStage.id}`}
              rows={5}
              value={activeStage.notes}
              data-testid="ws-stage-notes"
              onChange={(e) => {
                const val = e.target.value;
                updateLocalStage(activeStage.id, { notes: val });
                if (noteTimerRef.current) window.clearTimeout(noteTimerRef.current);
                noteTimerRef.current = window.setTimeout(() => {
                  void patchStage(activeStage.id, { notes: val });
                }, 500);
              }}
              placeholder="Record measurements, decisions, or observations for this stage..."
              className="ws-input text-xs"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function RequirementsRisksPanel({
  projectId,
  requirements,
  risks,
  onRequirementsChange,
  onRisksChange,
}: {
  projectId: string;
  requirements: RequirementRow[];
  risks: RiskRow[];
  onRequirementsChange: (next: RequirementRow[]) => void;
  onRisksChange: (next: RiskRow[]) => void;
}) {
  const [reqCat, setReqCat] = useState("runtime");
  const [reqLabel, setReqLabel] = useState("");
  const [reqVal, setReqVal] = useState("");
  const [reqUnit, setReqUnit] = useState("");

  const [riskTitle, setRiskTitle] = useState("");
  const [riskLikelihood, setRiskLikelihood] = useState<"low" | "medium" | "high">("medium");
  const [riskImpact, setRiskImpact] = useState<"low" | "medium" | "high">("high");
  const [riskMitigation, setRiskMitigation] = useState("");

  const addRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/workspace/projects/${projectId}/lifecycle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "requirement",
        category: reqCat,
        label: reqLabel,
        targetValue: reqVal,
        unit: reqUnit,
      }),
    });
    const data = await res.json();
    if (res.ok && data.item) {
      onRequirementsChange([...requirements, data.item]);
      setReqLabel("");
      setReqVal("");
      setReqUnit("");
    }
  };

  const addRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/workspace/projects/${projectId}/lifecycle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "risk",
        title: riskTitle,
        likelihood: riskLikelihood,
        impact: riskImpact,
        mitigation: riskMitigation,
      }),
    });
    const data = await res.json();
    if (res.ok && data.item) {
      onRisksChange([...risks, data.item]);
      setRiskTitle("");
      setRiskMitigation("");
    }
  };

  const removeItem = async (kind: "requirement" | "risk", itemId: string) => {
    const res = await fetch(`/api/workspace/projects/${projectId}/lifecycle`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, itemId }),
    });
    if (res.ok) {
      if (kind === "requirement") onRequirementsChange(requirements.filter((r) => r.id !== itemId));
      else onRisksChange(risks.filter((r) => r.id !== itemId));
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="ws-panel p-4 space-y-3">
        <h3 className="ws-display text-sm font-bold text-[var(--ws-gold)]">
          Requirements & Targets
        </h3>
        <form onSubmit={addRequirement} className="grid grid-cols-2 gap-2">
          <select
            value={reqCat}
            onChange={(e) => setReqCat(e.target.value)}
            data-testid="ws-req-category"
            className="ws-input text-xs"
          >
            <option value="size">Size</option>
            <option value="weight">Weight</option>
            <option value="runtime">Runtime</option>
            <option value="budget">Budget</option>
            <option value="environment">Environment</option>
            <option value="quantity">Quantity</option>
          </select>
          <input
            type="text"
            required
            placeholder="Label (e.g. Max weight)"
            value={reqLabel}
            onChange={(e) => setReqLabel(e.target.value)}
            data-testid="ws-req-label"
            className="ws-input text-xs"
          />
          <input
            type="text"
            required
            placeholder="Target value"
            value={reqVal}
            onChange={(e) => setReqVal(e.target.value)}
            data-testid="ws-req-value"
            className="ws-input text-xs"
          />
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Unit (g, min)"
              value={reqUnit}
              onChange={(e) => setReqUnit(e.target.value)}
              data-testid="ws-req-unit"
              className="ws-input text-xs"
            />
            <button type="submit" data-testid="ws-req-add" className="ws-btn text-xs px-3">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>

        {requirements.length === 0 ? (
          <p className="text-xs text-[var(--ws-muted)]">No requirements defined yet.</p>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {requirements.map((r) => (
              <li
                key={r.id}
                className="flex items-center justify-between border border-white/10 bg-black/25 px-3 py-2"
              >
                <div>
                  <span className="ws-mono text-[10px] uppercase text-[var(--ws-amber)] mr-2">
                    {r.category}
                  </span>
                  <span>{r.label}: </span>
                  <strong className="ws-mono text-[var(--ws-gold)]">
                    {r.targetValue} {r.unit}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem("requirement", r.id)}
                  aria-label="Delete requirement"
                  className="text-[var(--ws-muted)] hover:text-[var(--ws-danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="ws-panel p-4 space-y-3">
        <h3 className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4" />
          Risk Register & PoC Plan
        </h3>
        <form onSubmit={addRisk} className="space-y-2">
          <input
            type="text"
            required
            placeholder="What could break or delay this build?"
            value={riskTitle}
            onChange={(e) => setRiskTitle(e.target.value)}
            data-testid="ws-risk-title"
            className="ws-input text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={riskLikelihood}
              onChange={(e) => setRiskLikelihood(e.target.value as RiskRow["likelihood"])}
              data-testid="ws-risk-likelihood"
              className="ws-input text-xs"
            >
              <option value="low">Likelihood: Low</option>
              <option value="medium">Likelihood: Medium</option>
              <option value="high">Likelihood: High</option>
            </select>
            <select
              value={riskImpact}
              onChange={(e) => setRiskImpact(e.target.value as RiskRow["impact"])}
              data-testid="ws-risk-impact"
              className="ws-input text-xs"
            >
              <option value="low">Impact: Low</option>
              <option value="medium">Impact: Medium</option>
              <option value="high">Impact: High</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Mitigation or PoC test"
              value={riskMitigation}
              onChange={(e) => setRiskMitigation(e.target.value)}
              data-testid="ws-risk-mitigation"
              className="ws-input text-xs flex-1"
            />
            <button type="submit" data-testid="ws-risk-add" className="ws-btn text-xs">
              Add Risk
            </button>
          </div>
        </form>

        {risks.length === 0 ? (
          <p className="text-xs text-[var(--ws-muted)]">No risks logged yet.</p>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {risks.map((rk) => (
              <li
                key={rk.id}
                className="flex items-start justify-between border border-white/10 bg-black/25 px-3 py-2 gap-2"
              >
                <div>
                  <p className="font-medium text-[var(--ws-text)]">{rk.title}</p>
                  <p className="ws-mono text-[10px] text-[var(--ws-muted)]">
                    L:{rk.likelihood} · I:{rk.impact}
                    {rk.mitigation ? ` — ${rk.mitigation}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem("risk", rk.id)}
                  aria-label="Delete risk"
                  className="text-[var(--ws-muted)] hover:text-[var(--ws-danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function VersionsPanel({
  projectId,
  versions,
  currentBom,
  onVersionsChange,
}: {
  projectId: string;
  versions: ProjectVersionSnapshot[];
  currentBom: { key: string; name: string; qty: number }[];
  onVersionsChange: (next: ProjectVersionSnapshot[]) => void;
}) {
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [olderId, setOlderId] = useState<string>(versions[1]?.id ?? "");
  const [newerId, setNewerId] = useState<string>(versions[0]?.id ?? "");

  const saveVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/workspace/projects/${projectId}/lifecycle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "version",
          label: label.trim(),
          bom: currentBom,
          connections: [],
        }),
      });
      const data = await res.json();
      if (res.ok && data.item) {
        onVersionsChange([data.item, ...versions]);
        setLabel("");
      }
    } finally {
      setSaving(false);
    }
  };

  const older = versions.find((v) => v.id === olderId);
  const newer = versions.find((v) => v.id === newerId);
  const diff = older && newer ? diffVersions(older, newer) : null;

  return (
    <div className="space-y-4">
      <section className="ws-panel p-4 space-y-3">
        <h3 className="ws-display text-sm font-bold text-[var(--ws-gold)]">Save Version Snapshot</h3>
        <form onSubmit={saveVersion} className="flex gap-2">
          <input
            type="text"
            required
            placeholder="Version label (e.g. v1.0 Breadboard)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            data-testid="ws-version-label"
            className="ws-input text-xs flex-1"
          />
          <button type="submit" disabled={saving} data-testid="ws-version-save" className="ws-btn text-xs">
            {saving ? "Saving..." : "Save Version"}
          </button>
        </form>
      </section>

      <section className="ws-panel p-4 space-y-3">
        <h3 className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2">
          <GitCompare className="h-4 w-4" />
          Compare Versions
        </h3>
        {versions.length < 2 ? (
          <p className="text-xs text-[var(--ws-muted)]">
            Save at least two version snapshots to compare BOM and connection changes.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={olderId}
                onChange={(e) => setOlderId(e.target.value)}
                data-testid="ws-version-older"
                className="ws-input text-xs"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Base: {v.label}
                  </option>
                ))}
              </select>
              <select
                value={newerId}
                onChange={(e) => setNewerId(e.target.value)}
                data-testid="ws-version-newer"
                className="ws-input text-xs"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Compare: {v.label}
                  </option>
                ))}
              </select>
            </div>
            {diff && (
              <div className="space-y-2 text-xs border border-white/10 bg-black/25 p-3">
                {diff.bomAdded.length === 0 &&
                diff.bomRemoved.length === 0 &&
                diff.bomChanged.length === 0 ? (
                  <p className="text-[var(--ws-muted)]">No BOM differences between these versions.</p>
                ) : (
                  <>
                    {diff.bomAdded.map((b) => (
                      <p key={`add-${b.key}`} className="text-[var(--ws-ok)]">
                        + Added {b.qty}x {b.name}
                      </p>
                    ))}
                    {diff.bomRemoved.map((b) => (
                      <p key={`rem-${b.key}`} className="text-[var(--ws-danger)]">
                        - Removed {b.qty}x {b.name}
                      </p>
                    ))}
                    {diff.bomChanged.map((b) => (
                      <p key={`chg-${b.key}`} className="text-[var(--ws-warn)]">
                        ~ {b.name}: qty {b.fromQty} &rarr; {b.toQty}
                      </p>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export function LessonsPanel({
  projectId,
  lessons,
  onLessonsChange,
}: {
  projectId: string;
  lessons: LessonRow[];
  onLessonsChange: (next: LessonRow[]) => void;
}) {
  const [title, setTitle] = useState("");
  const [whatHappened, setWhatHappened] = useState("");
  const [nextTime, setNextTime] = useState("");
  const [tagsRaw, setTagsRaw] = useState("");

  const addLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    const tags = tagsRaw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const res = await fetch(`/api/workspace/projects/${projectId}/lifecycle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "lesson",
        title,
        whatHappened,
        nextTime,
        tags,
      }),
    });
    const data = await res.json();
    if (res.ok && data.item) {
      onLessonsChange([data.item, ...lessons]);
      setTitle("");
      setWhatHappened("");
      setNextTime("");
      setTagsRaw("");
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <form onSubmit={addLesson} className="lg:col-span-5 ws-panel p-4 space-y-2.5">
        <h3 className="ws-display text-sm font-bold text-[var(--ws-gold)] flex items-center gap-2">
          <BookOpen className="h-4 w-4" />
          Log Lesson Learned
        </h3>
        <input
          type="text"
          required
          placeholder="Title (e.g. L298N voltage drop)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          data-testid="ws-lesson-title"
          className="ws-input text-xs"
        />
        <textarea
          required
          rows={3}
          placeholder="What happened?"
          value={whatHappened}
          onChange={(e) => setWhatHappened(e.target.value)}
          data-testid="ws-lesson-what"
          className="ws-input text-xs"
        />
        <textarea
          rows={2}
          placeholder="What to do next time?"
          value={nextTime}
          onChange={(e) => setNextTime(e.target.value)}
          data-testid="ws-lesson-next"
          className="ws-input text-xs"
        />
        <input
          type="text"
          placeholder="Tags (comma-separated, e.g. power, motors)"
          value={tagsRaw}
          onChange={(e) => setTagsRaw(e.target.value)}
          data-testid="ws-lesson-tags"
          className="ws-input text-xs"
        />
        <button type="submit" data-testid="ws-lesson-add" className="ws-btn text-xs">
          Save Lesson
        </button>
      </form>

      <div className="lg:col-span-7 ws-panel p-4 space-y-3">
        <h3 className="ws-display text-sm font-bold text-[var(--ws-gold)]">Lessons Log</h3>
        {lessons.length === 0 ? (
          <p className="text-xs text-[var(--ws-muted)]">No lessons logged yet.</p>
        ) : (
          <div className="space-y-3">
            {lessons.map((l) => (
              <article key={l.id} className="border border-white/10 bg-black/25 p-3 space-y-1">
                <h4 className="text-xs font-semibold text-[var(--ws-text)]">{l.title}</h4>
                <p className="text-xs text-[var(--ws-muted)]">{l.whatHappened}</p>
                {l.nextTime && (
                  <p className="text-xs text-[var(--ws-ok)]">Next time: {l.nextTime}</p>
                )}
                {l.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {l.tags.map((t) => (
                      <span key={t} className="ws-chip">
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
