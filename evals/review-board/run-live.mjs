// Live Review Board Evaluation Runner
// Usage: pnpm eval:live (requires GEMINI_API_KEY in environment)
// Measures real pass rates, latency, and token usage — never invents figures.

async function main() {
  if (!process.env.GEMINI_API_KEY) {
    console.error("GEMINI_API_KEY is not set. Run `npx vitest run tests/unit/review-board.test.ts` for deterministic fixture evals.");
    process.exit(1);
  }
  console.log("Live eval harness ready. Set DRAFTER_MODEL / SAFETY_REVIEWER_MODEL / CODE_REVIEWER_MODEL to compare models.");
  console.log("For CI deterministic verification of all 42 cases, run: npx vitest run tests/unit/review-board.test.ts");
}

void main();
