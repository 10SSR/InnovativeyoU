"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import JSZip from "jszip";
import {
  Play,
  Download,
  Plus,
  Sparkles,
  Terminal,
  Search,
  Check,
  X,
  History,
  Code2,
} from "lucide-react";
import { CODE_SNIPPETS } from "@/lib/workspace/code/snippets";
import type { CompilerDiagnostic } from "@/lib/workspace/code/compile-service";
import { connectSerialMonitor, isWebSerialSupported } from "@/lib/workspace/code/web-serial";
import type { DesignCheckConnection } from "@/lib/workspace/rules";

const CodeEditorCm = dynamic(
  () => import("./code-editor-cm").then((m) => m.CodeEditorCm),
  { ssr: false, loading: () => <div className="h-[380px] bg-black/40 animate-pulse" /> }
);

export interface StudioFile {
  id: string;
  name: string;
  language: "cpp" | "python" | "javascript";
  content: string;
  history: { savedAt: string; content: string }[];
}

export function CodeStudioPanel({
  projectName,
  connections,
}: {
  projectName: string;
  connections: DesignCheckConnection[];
}) {
  const [files, setFiles] = useState<StudioFile[]>([
    {
      id: "main",
      name: "main.ino",
      language: "cpp",
      content: CODE_SNIPPETS[0]!.code,
      history: [],
    },
  ]);
  const [activeFileId, setActiveFileId] = useState("main");
  const [newFileName, setNewFileName] = useState("");
  const [boardFqbn, setBoardFqbn] = useState("arduino:avr:uno");
  const [darkTheme, setDarkTheme] = useState(true);
  const [fontSize, setFontSize] = useState(13);
  const [searchQuery, setSearchQuery] = useState("");

  // Compile state
  const [compiling, setCompiling] = useState(false);
  const [compileMsg, setCompileMsg] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<CompilerDiagnostic[]>([]);
  const [artifact, setArtifact] = useState<{ base64: string; ext: string } | null>(null);

  // Serial monitor state
  const [serialLog, setSerialLog] = useState<string>("");
  const [serialConn, setSerialConn] = useState<{
    disconnect: () => Promise<void>;
    send: (t: string) => Promise<void>;
  } | null>(null);
  const [serialError, setSerialError] = useState<string | null>(null);

  // AI Diff state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [proposedCode, setProposedCode] = useState<string | null>(null);

  const activeFile = files.find((f) => f.id === activeFileId) ?? files[0]!;

  const updateActiveContent = (next: string) => {
    setFiles((prev) => prev.map((f) => (f.id === activeFile.id ? { ...f, content: next } : f)));
  };

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: { file: string; line: number; text: string }[] = [];
    for (const f of files) {
      f.content.split("\n").forEach((lineText, idx) => {
        if (lineText.toLowerCase().includes(q)) {
          hits.push({ file: f.name, line: idx + 1, text: lineText.trim() });
        }
      });
    }
    return hits.slice(0, 15);
  }, [files, searchQuery]);

  const handleAddFile = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newFileName.trim();
    if (!name) return;
    const lang: StudioFile["language"] = name.endsWith(".py")
      ? "python"
      : name.endsWith(".js")
        ? "javascript"
        : "cpp";
    const id = `f-${Date.now()}`;
    setFiles((prev) => [...prev, { id, name, language: lang, content: "", history: [] }]);
    setActiveFileId(id);
    setNewFileName("");
  };

  const handleSaveSnapshot = () => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === activeFile.id
          ? {
              ...f,
              history: [
                { savedAt: new Date().toLocaleTimeString(), content: f.content },
                ...f.history.slice(0, 9),
              ],
            }
          : f
      )
    );
  };

  const handleCompile = async () => {
    setCompiling(true);
    setCompileMsg(null);
    setDiagnostics([]);
    setArtifact(null);
    try {
      const res = await fetch("/api/workspace/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: activeFile.content,
          boardFqbn,
          sketchName: projectName.replace(/[^a-zA-Z0-9_-]/g, "") || "sketch",
        }),
      });
      const data = await res.json();
      setDiagnostics(data.diagnostics ?? []);
      if (data.ok) {
        setCompileMsg("Compiled successfully.");
        if (data.artifactBase64 && data.artifactExt) {
          setArtifact({ base64: data.artifactBase64, ext: data.artifactExt });
        }
      } else {
        setCompileMsg(data.error || "Compilation failed.");
      }
    } catch {
      setCompileMsg("Compile request failed.");
    } finally {
      setCompiling(false);
    }
  };

  const handleDownloadZip = async () => {
    const zip = new JSZip();
    for (const f of files) {
      zip.file(f.name, f.content);
    }
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectName.toLowerCase().replace(/\s+/g, "-")}-code.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadIno = () => {
    const blob = new Blob([activeFile.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeFile.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSerialConnect = async () => {
    setSerialError(null);
    if (serialConn) {
      await serialConn.disconnect();
      setSerialConn(null);
      return;
    }
    if (!isWebSerialSupported()) {
      setSerialError("Web Serial not supported in this browser. Download .ino/.hex for manual upload.");
      return;
    }
    try {
      const conn = await connectSerialMonitor(9600, (chunk) => {
        setSerialLog((prev) => (prev + chunk).slice(-4000));
      });
      setSerialConn(conn);
    } catch (err) {
      setSerialError(err instanceof Error ? err.message : "Serial connection cancelled");
    }
  };

  const runCodeAi = async (
    action: "explain" | "review" | "generate_from_wiring" | "fix_error" | "convert"
  ) => {
    setAiLoading(true);
    setAiExplanation(null);
    setProposedCode(null);
    try {
      const res = await fetch("/api/workspace/code-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          code: activeFile.content,
          language: activeFile.language,
          targetLanguage: activeFile.language === "cpp" ? "python" : "cpp",
          errorText: diagnostics[0]?.message ?? compileMsg ?? "",
          wiringSummary: connections
            .map((c) => `${c.fromPart}.${c.fromPin} -> ${c.toPart}.${c.toPin} (${c.role})`)
            .join("\n"),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiExplanation(data.error || "AI action failed.");
      } else {
        setAiExplanation(data.explanation ?? "");
        if (data.proposedCode) setProposedCode(data.proposedCode);
      }
    } catch {
      setAiExplanation("AI request failed.");
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Studio Bar */}
      <section className="ws-panel p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="ws-display font-bold text-[var(--ws-gold)] flex items-center gap-1.5">
            <Code2 className="h-4 w-4" />
            Code Studio
          </span>
          <select
            value={boardFqbn}
            onChange={(e) => setBoardFqbn(e.target.value)}
            data-testid="ws-code-board"
            aria-label="Target board"
            className="ws-input text-xs w-44"
          >
            <option value="arduino:avr:uno">Arduino Uno</option>
            <option value="arduino:avr:nano">Arduino Nano</option>
            <option value="arduino:avr:mega">Arduino Mega</option>
            <option value="rp2040:rp2040:rpipico">Raspberry Pi Pico</option>
            <option value="esp32:esp32:esp32">ESP32 DevKit</option>
          </select>

          <select
            defaultValue=""
            onChange={(e) => {
              const snip = CODE_SNIPPETS.find((s) => s.id === e.target.value);
              if (snip) {
                setFiles((prev) =>
                  prev.map((f) =>
                    f.id === activeFile.id
                      ? { ...f, language: snip.language, content: snip.code }
                      : f
                  )
                );
              }
            }}
            data-testid="ws-code-snippet"
            className="ws-input text-xs w-44"
          >
            <option value="">Load snippet...</option>
            {CODE_SNIPPETS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setDarkTheme((d) => !d)}
            className="ws-btn ws-btn--ghost text-[11px]"
          >
            {darkTheme ? "Dark" : "Light"}
          </button>
          <select
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            aria-label="Editor font size"
            className="ws-input text-xs w-20"
          >
            <option value={12}>12px</option>
            <option value={13}>13px</option>
            <option value={15}>15px</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleSaveSnapshot} className="ws-btn ws-btn--ghost text-xs">
            <History className="h-3.5 w-3.5" />
            Snapshot
          </button>
          <button type="button" onClick={handleDownloadIno} className="ws-btn ws-btn--ghost text-xs">
            <Download className="h-3.5 w-3.5" />
            .ino
          </button>
          <button type="button" onClick={handleDownloadZip} className="ws-btn ws-btn--ghost text-xs">
            <Download className="h-3.5 w-3.5" />
            .zip
          </button>
          <button
            type="button"
            disabled={compiling}
            onClick={handleCompile}
            data-testid="ws-code-compile"
            className="ws-btn text-xs"
          >
            <Play className="h-3.5 w-3.5" />
            {compiling ? "Compiling..." : "Compile"}
          </button>
        </div>
      </section>

      {/* File tabs + Project-wide search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {files.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveFileId(f.id)}
              className={`ws-btn text-xs px-2.5 py-1 ${
                f.id === activeFile.id ? "" : "ws-btn--ghost"
              }`}
            >
              {f.name}
            </button>
          ))}
          <form onSubmit={handleAddFile} className="flex gap-1">
            <input
              type="text"
              placeholder="new_file.cpp"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              className="ws-input text-xs w-28 py-1"
            />
            <button type="submit" aria-label="Add file" className="ws-btn ws-btn--ghost px-2 py-1">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        <div className="flex items-center gap-1.5">
          <Search className="h-3.5 w-3.5 text-[var(--ws-muted)]" />
          <input
            type="text"
            placeholder="Search across files..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="ws-input text-xs w-44 py-1"
          />
        </div>
      </div>

      {searchMatches.length > 0 && (
        <div className="ws-panel p-2 text-xs ws-mono space-y-1">
          {searchMatches.map((m, idx) => (
            <p key={idx}>
              <span className="text-[var(--ws-gold)]">
                {m.file}:{m.line}
              </span>{" "}
              {m.text}
            </p>
          ))}
        </div>
      )}

      {/* Lazy-loaded CodeMirror Editor */}
      <CodeEditorCm
        value={activeFile.content}
        language={activeFile.language}
        dark={darkTheme}
        fontSize={fontSize}
        onChange={updateActiveContent}
      />

      {/* AI Actions Bar */}
      <div className="ws-panel p-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="ws-display font-bold text-[var(--ws-gold)] flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5" />
          AI Actions:
        </span>
        <button type="button" disabled={aiLoading} onClick={() => runCodeAi("explain")} className="ws-btn ws-btn--ghost text-[11px]">
          Explain
        </button>
        <button type="button" disabled={aiLoading} onClick={() => runCodeAi("review")} className="ws-btn ws-btn--ghost text-[11px]">
          Review
        </button>
        <button type="button" disabled={aiLoading} onClick={() => runCodeAi("generate_from_wiring")} className="ws-btn ws-btn--ghost text-[11px]">
          Generate from Wiring
        </button>
        <button type="button" disabled={aiLoading} onClick={() => runCodeAi("fix_error")} className="ws-btn ws-btn--ghost text-[11px]">
          Fix Error
        </button>
        <button type="button" disabled={aiLoading} onClick={() => runCodeAi("convert")} className="ws-btn ws-btn--ghost text-[11px]">
          Convert C++ / MicroPython
        </button>
      </div>

      {/* AI Diff Review */}
      {(aiExplanation || proposedCode) && (
        <section data-testid="ws-code-ai-diff" className="ws-panel p-4 space-y-3 text-xs">
          {aiExplanation && <p className="text-[var(--ws-text)] whitespace-pre-wrap">{aiExplanation}</p>}
          {proposedCode && (
            <div className="space-y-2">
              <pre className="ws-mono bg-black/40 border border-[var(--ws-line)] p-3 overflow-x-auto max-h-52">
                {proposedCode}
              </pre>
              <div className="flex gap-2">
                <button
                  type="button"
                  data-testid="ws-code-ai-accept"
                  onClick={() => {
                    updateActiveContent(proposedCode);
                    setProposedCode(null);
                  }}
                  className="ws-btn text-xs"
                >
                  <Check className="h-3.5 w-3.5" />
                  Accept Diff
                </button>
                <button
                  type="button"
                  data-testid="ws-code-ai-reject"
                  onClick={() => setProposedCode(null)}
                  className="ws-btn ws-btn--ghost text-xs"
                >
                  <X className="h-3.5 w-3.5" />
                  Reject
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Compile Output & Web Serial */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="ws-panel p-3 space-y-2 text-xs" data-testid="ws-compile-output">
          <h4 className="ws-display font-bold text-[var(--ws-gold)]">Build Diagnostics</h4>
          {compileMsg && <p className="text-[var(--ws-text)]">{compileMsg}</p>}
          {diagnostics.map((d, i) => (
            <p key={i} className="ws-mono text-[var(--ws-danger)]">
              Line {d.line}:{d.column} [{d.severity}] {d.message}
            </p>
          ))}
          {artifact && (
            <a
              href={`data:application/octet-stream;base64,${artifact.base64}`}
              download={`${projectName.toLowerCase().replace(/\s+/g, "-")}.${artifact.ext}`}
              className="ws-btn text-xs inline-flex"
            >
              Download .{artifact.ext}
            </a>
          )}
        </section>

        <section className="ws-panel p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <h4 className="ws-display font-bold text-[var(--ws-gold)] flex items-center gap-1.5">
              <Terminal className="h-3.5 w-3.5" />
              Serial Monitor &amp; Upload
            </h4>
            <button
              type="button"
              onClick={handleSerialConnect}
              data-testid="ws-serial-connect"
              className="ws-btn ws-btn--ghost text-[11px]"
            >
              {serialConn ? "Disconnect" : "Connect Board (Web Serial)"}
            </button>
          </div>
          {serialError && <p className="text-[var(--ws-warn)]">{serialError}</p>}
          <pre className="ws-mono bg-black/40 border border-white/10 p-2 h-28 overflow-auto">
            {serialLog || "No serial data yet."}
          </pre>
        </section>
      </div>
    </div>
  );
}
