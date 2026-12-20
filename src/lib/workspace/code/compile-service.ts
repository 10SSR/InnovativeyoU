import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export interface CompilerDiagnostic {
  line: number;
  column: number;
  severity: "error" | "warning";
  message: string;
}

export interface CompileResult {
  ok: boolean;
  configured: boolean;
  boardFqbn: string;
  diagnostics: CompilerDiagnostic[];
  stdout: string;
  stderr: string;
  artifactBase64?: string;
  artifactExt?: "hex" | "bin" | "uf2";
  error?: string;
}

export const MAX_CODE_BYTES = 128 * 1024;
export const COMPILE_TIMEOUT_MS = 15_000;

const BLOCKED_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /#include\s*<\s*(sys\/socket\.h|netdb\.h|arpa\/inet\.h|curl\/curl\.h)\s*>/i, reason: "Network headers are blocked in sandboxed builds." },
  { pattern: /\b(system|popen|execve|execl|fork)\s*\(/i, reason: "Process execution calls are blocked in sandboxed builds." },
  { pattern: /\b(curl|wget|nc|netcat)\b/i, reason: "External network tools are blocked." },
];

export function checkSandboxPolicy(code: string): { allowed: boolean; reason?: string } {
  if (Buffer.byteLength(code, "utf8") > MAX_CODE_BYTES) {
    return { allowed: false, reason: "Sketch exceeds 128 KB size limit." };
  }
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.pattern.test(code)) {
      return { allowed: false, reason: rule.reason };
    }
  }
  return { allowed: true };
}

export function parseCompilerDiagnostics(stderr: string): CompilerDiagnostic[] {
  const diagnostics: CompilerDiagnostic[] = [];
  const lineRe = /^.+?:(\d+):(\d+):\s*(error|warning|fatal error):\s*(.+)$/gim;
  let m: RegExpExecArray | null;
  while ((m = lineRe.exec(stderr)) !== null) {
    diagnostics.push({
      line: Number(m[1]),
      column: Number(m[2]),
      severity: m[3]!.toLowerCase().includes("warning") ? "warning" : "error",
      message: m[4]!.trim(),
    });
  }
  return diagnostics;
}

export async function compileSketch({
  code,
  boardFqbn = "arduino:avr:uno",
  sketchName = "sketch",
}: {
  code: string;
  boardFqbn?: string;
  sketchName?: string;
}): Promise<CompileResult> {
  const policy = checkSandboxPolicy(code);
  if (!policy.allowed) {
    return {
      ok: false,
      configured: true,
      boardFqbn,
      diagnostics: [{ line: 1, column: 1, severity: "error", message: policy.reason! }],
      stdout: "",
      stderr: policy.reason!,
      error: policy.reason,
    };
  }

  const remoteUrl = process.env.COMPILE_SERVICE_URL;
  if (remoteUrl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), COMPILE_TIMEOUT_MS);
    try {
      const res = await fetch(`${remoteUrl.replace(/\/$/, "")}/compile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, boardFqbn, sketchName }),
        signal: controller.signal,
      });
      const data = (await res.json()) as CompileResult;
      return data;
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "AbortError"
          ? "Compile timed out after 15s."
          : "Remote compile service failed.";
      return {
        ok: false,
        configured: true,
        boardFqbn,
        diagnostics: [],
        stdout: "",
        stderr: msg,
        error: msg,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  const cliBin = process.env.ARDUINO_CLI_PATH || "arduino-cli";
  const safeName = sketchName.replace(/[^a-zA-Z0-9_-]/g, "") || "sketch";
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "iu-build-"));
  const sketchDir = path.join(tmpDir, safeName);
  const outDir = path.join(tmpDir, "out");

  try {
    await fs.mkdir(sketchDir, { recursive: true });
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(path.join(sketchDir, `${safeName}.ino`), code, "utf8");

    const { stdout, stderr, exitCode, killed } = await new Promise<{
      stdout: string;
      stderr: string;
      exitCode: number;
      killed: boolean;
    }>((resolve) => {
      execFile(
        cliBin,
        ["compile", "--fqbn", boardFqbn, "--output-dir", outDir, "--no-color", sketchDir],
        { timeout: COMPILE_TIMEOUT_MS, maxBuffer: 2 * 1024 * 1024 },
        (err, out, errOut) => {
          if (!err) {
            resolve({ stdout: out, stderr: errOut, exitCode: 0, killed: false });
            return;
          }
          const e = err as NodeJS.ErrnoException & { killed?: boolean; code?: unknown };
          if (e.code === "ENOENT") {
            resolve({ stdout: "", stderr: "ENOENT", exitCode: -1, killed: false });
            return;
          }
          resolve({
            stdout: out ?? "",
            stderr: errOut ?? err.message,
            exitCode: typeof e.code === "number" ? e.code : 1,
            killed: Boolean(e.killed),
          });
        }
      );
    });

    if (exitCode === -1 && stderr === "ENOENT") {
      return {
        ok: false,
        configured: false,
        boardFqbn,
        diagnostics: [],
        stdout: "",
        stderr: "",
        error:
          "Compile toolchain (arduino-cli) is not installed in this environment. Set ARDUINO_CLI_PATH or COMPILE_SERVICE_URL.",
      };
    }

    if (killed) {
      return {
        ok: false,
        configured: true,
        boardFqbn,
        diagnostics: [],
        stdout,
        stderr: "Compilation timed out (15s limit).",
        error: "Compilation timed out (15s limit).",
      };
    }

    const diagnostics = parseCompilerDiagnostics(stderr);
    if (exitCode !== 0) {
      return {
        ok: false,
        configured: true,
        boardFqbn,
        diagnostics,
        stdout,
        stderr,
        error: diagnostics[0]?.message || "Compilation failed.",
      };
    }

    const outFiles = await fs.readdir(outDir);
    const artifact =
      outFiles.find((f) => f.endsWith(".hex")) ??
      outFiles.find((f) => f.endsWith(".bin")) ??
      outFiles.find((f) => f.endsWith(".uf2"));

    let artifactBase64: string | undefined;
    let artifactExt: "hex" | "bin" | "uf2" | undefined;
    if (artifact) {
      const buf = await fs.readFile(path.join(outDir, artifact));
      artifactBase64 = buf.toString("base64");
      artifactExt = artifact.split(".").pop() as "hex" | "bin" | "uf2";
    }

    return {
      ok: true,
      configured: true,
      boardFqbn,
      diagnostics,
      stdout,
      stderr,
      artifactBase64,
      artifactExt,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
