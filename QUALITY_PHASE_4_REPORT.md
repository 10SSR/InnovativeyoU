# Phase 4 Report — Data-Driven Guide Content

## Implemented Changes (`src/lib/guides/pdf-renderer.tsx`)
1. **Cover**: Replaced the generic purple square with the real unmodified logo (`public/images/logo.png` via `<Image>`), honest design status badge (`Build Guide · Draft Design` vs `Verified blueprint`), key-facts cards (Difficulty, Estimated time, Parts count, Steps/Est. cost when `SHOW_PRICES` is on), and a "What is inside" overview block.
2. **Parts Table**: Shows clean availability (`In catalogue (coming soon)` / `Not sold by us`), prices strictly gated behind `SHOP_MODE=live` AND `SHOW_PRICES=true|1|on`, estimated total row when prices are shown, and sanitized part descriptions (removes `"optical isolation"` on L298N).
3. **"Checked by InnovativeyoU" Panel**: Replaced raw `VALIDATION WARNINGS` dump with a compact check summary + up to 6 consolidated `"Notes to verify before powering"` lines (`consolidateWarnings`).
4. **Wiring Table**: Resolves internal IDs (`batt`, `l298n`, `shifter`, `esp32`) to human names via `resolvePartDisplayName()`, classifies wire types accurately (`power`, `ground`, `motor`, `signal`), suggests wire colours, and adds a `[ ]` checkbox column.
5. **Code Section**: Formats every code block with `formatCodeForPdf()` preserving 2-space indentation, line numbers, subtle syntax colouring, and unbalanced-brace notice.
