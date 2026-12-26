# PCB Studio — Phase 2 Report (Gerber Parser, Writer & Round-Trip)

## Built

- `src/lib/pcb/gerber-parser.ts` — RS-274X / X2 Gerber parser (`%FS`, `%MO`, `%AD`, `%LP`, `%TF.*`, `%TO.N`, `%TD`, `G01/G02/G03`, `G36/G37`, `D01/D02/D03`) and Excellon drill parser (`M48`, `METRIC`/`INCH`, `T#C#`, `X/Y` hits, X2 comments). Auto-detects layer roles from X2 `FileFunction` and standard filenames. Computes bounding box, drill tool table, net list, and honest warnings on corrupt/unsupported files.
- `src/lib/pcb/gerber-writer.ts` — RS-274X + X2 Gerber exporter, Excellon drill exporter (PTH & NPTH separated), pick-and-place CSV, BOM CSV, SVG plot, and ZIP fabrication package builder (`jszip`).
- `tests/unit/pcb/gerber.test.ts` — Round-trip and independent-parser verification tests.

## Gate Status

- **Unit tests:** 3/3 passed (verified aperture-expanded outline bbox of `30.1 × 20.1 mm` for a `30 × 20 mm` outline stroked with `0.1 mm` line width).
- Proceeding to **Phase 3: Curated Footprints & Symbols Library**.
