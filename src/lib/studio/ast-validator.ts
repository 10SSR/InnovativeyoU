export interface AstValidationResult {
  ok: boolean;
  errors: string[];
  sanitizedCode: string;
}

const ALLOWED_IYU_METHODS = new Set([
  "part",
  "box",
  "cylinder",
  "sphere",
  "plate",
  "tube",
  "group",
  "wire",
  "label",
  "animate",
  "camera",
]);

const ALLOWED_MATH_MEMBERS = new Set([
  "PI",
  "E",
  "LN2",
  "LN10",
  "SQRT2",
  "abs",
  "acos",
  "asin",
  "atan",
  "atan2",
  "ceil",
  "cos",
  "floor",
  "max",
  "min",
  "pow",
  "round",
  "sign",
  "sin",
  "sqrt",
  "tan",
  "trunc",
]);

const FORBIDDEN_IDENTIFIERS = new Set([
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "eval",
  "Function",
  "AsyncFunction",
  "GeneratorFunction",
  "import",
  "require",
  "module",
  "exports",
  "window",
  "document",
  "globalThis",
  "global",
  "self",
  "parent",
  "top",
  "frames",
  "opener",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "cookie",
  "navigator",
  "location",
  "history",
  "setTimeout",
  "setInterval",
  "setImmediate",
  "requestAnimationFrame",
  "queueMicrotask",
  "Worker",
  "SharedWorker",
  "ServiceWorker",
  "process",
  "Buffer",
  "Proxy",
  "Reflect",
  "Object",
  "Array",
  "String",
  "Number",
  "Boolean",
  "Symbol",
  "Error",
  "Promise",
  "Date",
  "RegExp",
  "JSON",
  "constructor",
  "__proto__",
  "prototype",
  "this",
  "super",
  "arguments",
  "new",
  "delete",
  "class",
  "function",
  "async",
  "await",
  "yield",
  "with",
  "try",
  "catch",
  "throw",
  "debugger",
  "var",
  "postMessage",
  "alert",
  "prompt",
  "confirm",
  "open",
  "close",
  "sendBeacon",
  "crypto",
  "atob",
  "btoa",
]);

const ALLOWED_KEYWORDS = new Set([
  "const",
  "let",
  "for",
  "if",
  "else",
  "true",
  "false",
  "null",
]);

type TokenType = "ident" | "number" | "string" | "punct" | "eof";

interface Token {
  type: TokenType;
  value: string;
  line: number;
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:js|javascript|ts|typescript)?\s*([\s\S]*?)```$/i);
  return (match ? match[1]! : trimmed).trim();
}

function tokenize(code: string): { tokens: Token[]; error?: string } {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;

  while (i < code.length) {
    const ch = code[i]!;
    if (ch === "\n") {
      line += 1;
      i += 1;
      continue;
    }
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    // Line comment
    if (ch === "/" && code[i + 1] === "/") {
      while (i < code.length && code[i] !== "\n") i += 1;
      continue;
    }
    // Block comment
    if (ch === "/" && code[i + 1] === "*") {
      i += 2;
      while (i < code.length && !(code[i] === "*" && code[i + 1] === "/")) {
        if (code[i] === "\n") line += 1;
        i += 1;
      }
      if (i >= code.length) return { tokens, error: "Unterminated block comment" };
      i += 2;
      continue;
    }
    // Template literals disallowed (prevents expression injection)
    if (ch === "`") {
      return { tokens, error: `Template literals are not allowed (line ${line})` };
    }
    // Strings
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let val = "";
      i += 1;
      while (i < code.length && code[i] !== quote) {
        if (code[i] === "\\") {
          const next = code[i + 1];
          if (next === "n") val += "\n";
          else if (next === "t") val += "\t";
          else if (next === "\\" || next === '"' || next === "'") val += next;
          else if (next === "x" || next === "u") {
            return { tokens, error: `Escape sequences \\x / \\u are not allowed (line ${line})` };
          } else {
            val += next ?? "";
          }
          i += 2;
        } else {
          if (code[i] === "\n") return { tokens, error: `Unterminated string (line ${line})` };
          val += code[i];
          i += 1;
        }
      }
      if (i >= code.length) return { tokens, error: `Unterminated string (line ${line})` };
      i += 1;
      tokens.push({ type: "string", value: val, line });
      continue;
    }
    // Numbers
    if (/[0-9]/.test(ch)) {
      let val = "";
      while (i < code.length && /[0-9._eE]/.test(code[i]!)) {
        val += code[i];
        i += 1;
      }
      if (!/^(?:\d+(?:\.\d+)?|\d+\.|\.\d+)(?:[eE][+-]?\d+)?$/.test(val.replace(/_/g, ""))) {
        return { tokens, error: `Invalid numeric literal "${val}" (line ${line})` };
      }
      tokens.push({ type: "number", value: val, line });
      continue;
    }
    // Identifiers
    if (/[a-zA-Z_$]/.test(ch)) {
      let val = "";
      while (i < code.length && /[a-zA-Z0-9_$]/.test(code[i]!)) {
        val += code[i];
        i += 1;
      }
      tokens.push({ type: "ident", value: val, line });
      continue;
    }
    // Two/three-char punctuation
    const three = code.slice(i, i + 3);
    if (three === "===" || three === "!==") {
      tokens.push({ type: "punct", value: three, line });
      i += 3;
      continue;
    }
    const two = code.slice(i, i + 2);
    if (
      two === "=>" ||
      two === "++" ||
      two === "--" ||
      two === "<=" ||
      two === ">=" ||
      two === "==" ||
      two === "!=" ||
      two === "+=" ||
      two === "-=" ||
      two === "*=" ||
      two === "/=" ||
      two === "&&" ||
      two === "||" ||
      two === "?."
    ) {
      tokens.push({ type: "punct", value: two, line });
      i += 2;
      continue;
    }
    if ("{}()[],.;:+-*/%<>!=?".includes(ch)) {
      tokens.push({ type: "punct", value: ch, line });
      i += 1;
      continue;
    }
    return { tokens, error: `Disallowed character "${ch}" (line ${line})` };
  }

  tokens.push({ type: "eof", value: "", line });
  return { tokens };
}

/**
 * Strict static validator for Builder AI generated `iyu` scene code.
 * Allows only: `iyu.*` calls, `Math.*`, literals, simple arithmetic, `const`/`let`,
 * and bounded `for` loops (<= maxLoopIterations). Rejects everything else.
 */
export function validateBuilderCode(
  rawCode: string,
  opts: { maxLoopIterations?: number; maxLength?: number } = {}
): AstValidationResult {
  const maxLoop = opts.maxLoopIterations ?? 200;
  const maxLen = opts.maxLength ?? 20_000;
  const sanitizedCode = stripCodeFences(rawCode);
  const errors: string[] = [];

  if (!sanitizedCode) {
    return { ok: false, errors: ["Generated code is empty."], sanitizedCode };
  }
  if (sanitizedCode.length > maxLen) {
    return { ok: false, errors: [`Generated code exceeds max length (${maxLen} chars).`], sanitizedCode };
  }

  const lexed = tokenize(sanitizedCode);
  if (lexed.error) {
    return { ok: false, errors: [lexed.error], sanitizedCode };
  }
  const tokens = lexed.tokens;

  const declaredLocals = new Set<string>();
  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let iyuCalls = 0;

  for (let i = 0; i < tokens.length - 1; i++) {
    const tok = tokens[i]!;
    const prev = i > 0 ? tokens[i - 1]! : null;
    const next = tokens[i + 1]!;

    if (tok.type === "punct") {
      if (tok.value === "=>") {
        errors.push(`Arrow functions are not allowed (line ${tok.line})`);
      } else if (tok.value === "?.") {
        errors.push(`Optional chaining is not allowed (line ${tok.line})`);
      } else if (tok.value === "{") {
        braceDepth += 1;
      } else if (tok.value === "}") {
        braceDepth -= 1;
        if (braceDepth < 0) errors.push(`Unmatched "}" (line ${tok.line})`);
      } else if (tok.value === "(") {
        parenDepth += 1;
      } else if (tok.value === ")") {
        parenDepth -= 1;
        if (parenDepth < 0) errors.push(`Unmatched ")" (line ${tok.line})`);
      } else if (tok.value === "[") {
        bracketDepth += 1;
      } else if (tok.value === "]") {
        bracketDepth -= 1;
        if (bracketDepth < 0) errors.push(`Unmatched "]" (line ${tok.line})`);
      }
      continue;
    }

    if (tok.type === "ident") {
      const name = tok.value;

      // Property key in object literal or member access
      const isMemberAfterDot = prev?.type === "punct" && prev.value === ".";
      const isObjectKey =
        (prev?.type === "punct" && (prev.value === "{" || prev.value === ",")) &&
        next.type === "punct" &&
        next.value === ":";

      if (isMemberAfterDot) {
        const owner = i >= 2 ? tokens[i - 2]! : null;
        if (owner?.type === "ident" && owner.value === "iyu") {
          if (!ALLOWED_IYU_METHODS.has(name)) {
            errors.push(`Disallowed iyu method "iyu.${name}" (line ${tok.line})`);
          } else {
            iyuCalls += 1;
          }
          continue;
        }
        if (owner?.type === "ident" && owner.value === "Math") {
          if (!ALLOWED_MATH_MEMBERS.has(name)) {
            errors.push(`Disallowed Math member "Math.${name}" (line ${tok.line})`);
          }
          continue;
        }
        if (FORBIDDEN_IDENTIFIERS.has(name)) {
          errors.push(`Forbidden member access ".${name}" (line ${tok.line})`);
          continue;
        }
        errors.push(`Arbitrary member access ".${name}" is not allowed (line ${tok.line})`);
        continue;
      }

      if (isObjectKey) {
        if (name === "__proto__" || name === "constructor" || name === "prototype") {
          errors.push(`Forbidden object key "${name}" (line ${tok.line})`);
        }
        continue;
      }

      if (FORBIDDEN_IDENTIFIERS.has(name)) {
        errors.push(`Forbidden identifier "${name}" (line ${tok.line})`);
        continue;
      }

      if (name === "while" || name === "do") {
        errors.push(`Unbounded "${name}" loops are not allowed; use a bounded for loop (line ${tok.line})`);
        continue;
      }

      // Check bounded for loop: for (let i = 0; i < N; i++)
      if (name === "for") {
        const loopSlice = tokens.slice(i, i + 18);
        const cmpIdx = loopSlice.findIndex(
          (t) => t.type === "punct" && (t.value === "<" || t.value === "<=")
        );
        const boundTok = cmpIdx >= 0 ? loopSlice[cmpIdx + 1] : null;
        if (!boundTok || boundTok.type !== "number") {
          errors.push(`for loop must use a literal numeric upper bound <= ${maxLoop} (line ${tok.line})`);
        } else {
          const boundVal = Number(boundTok.value);
          if (!Number.isFinite(boundVal) || boundVal > maxLoop || boundVal < 0) {
            errors.push(`for loop bound ${boundVal} exceeds max ${maxLoop} iterations (line ${tok.line})`);
          }
        }
        continue;
      }

      // Track local const/let variable declarations
      if (prev?.type === "ident" && (prev.value === "const" || prev.value === "let")) {
        declaredLocals.add(name);
        continue;
      }

      if (name === "iyu" || name === "Math") {
        if (next.type !== "punct" || next.value !== ".") {
          errors.push(`"${name}" may only be used with dot member access (line ${tok.line})`);
        }
        continue;
      }

      if (ALLOWED_KEYWORDS.has(name)) {
        continue;
      }

      if (declaredLocals.has(name)) {
        // Disallow calling local variables as functions
        if (next.type === "punct" && next.value === "(") {
          errors.push(`Calling local variable "${name}()" is not allowed (line ${tok.line})`);
        }
        continue;
      }

      errors.push(`Identifier "${name}" is not on the allowlist (line ${tok.line})`);
    }
  }

  // Disallow computed bracket access on iyu / Math
  for (let i = 0; i < tokens.length - 1; i++) {
    const t = tokens[i]!;
    const n = tokens[i + 1]!;
    if (
      t.type === "ident" &&
      (t.value === "iyu" || t.value === "Math") &&
      n.type === "punct" &&
      n.value === "["
    ) {
      errors.push(`Computed bracket access "${t.value}[...]" is not allowed (line ${t.line})`);
    }
  }

  if (braceDepth !== 0 || parenDepth !== 0 || bracketDepth !== 0) {
    errors.push("Unbalanced brackets/braces/parentheses.");
  }

  if (errors.length === 0 && iyuCalls === 0) {
    errors.push("Code must contain at least one iyu.* call.");
  }

  return {
    ok: errors.length === 0,
    errors,
    sanitizedCode,
  };
}
