# Code Studio Architecture & Licences

## Editor
- **CodeMirror 6** (`@codemirror/view`, `@codemirror/state`, `@codemirror/lang-cpp`, `@codemirror/lang-python`, `@codemirror/lang-javascript`, `@codemirror/theme-one-dark`, `@codemirror/autocomplete`, `@codemirror/search`, `@codemirror/commands`) — **MIT Licence**.
- Lazy-loaded via `next/dynamic(..., { ssr: false })` only inside the Code Studio tab so the Command Deck landing page bundle is unaffected.
- **JSZip** (`jszip`) — **MIT / GPLv3 dual-licenced** (used under MIT for `.zip` project export).

## Compilation & Sandboxing
- Compilation runs server-side via `/api/workspace/compile` (never executing user code on the web server):
  1. Static sandbox policy checks code size (<= 128 KB) and blocks network/shell primitives (`system()`, `popen()`, `<sys/socket.h>`, etc.).
  2. When `COMPILE_SERVICE_URL` is configured, requests are forwarded to an isolated build container.
  3. Otherwise, `arduino-cli` (`ARDUINO_CLI_PATH` or `arduino-cli` on `PATH`) is invoked in an isolated temp directory with a strict 15 s timeout.
  4. If neither is available, the API returns `503` with `configured: false` honestly instead of fabricating build artifacts.

## Board Upload & AI Actions
- Browser **Web Serial API** (`navigator.serial`) for serial monitor & flashing where supported, with manual `.ino`/`.hex` download fallback.
- Server-side Gemini (`@google/genai`) via `/api/workspace/code-ai` with explicit diff accept/reject.
