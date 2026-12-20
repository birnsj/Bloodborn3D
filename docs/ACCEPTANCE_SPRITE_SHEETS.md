# Acceptance — Sprite sheets (flipbook textures)

Designer-approved 2026-12-19: one sprite-sheet record per texture, grid detection, a Sprite Sheet section in
Edit Image, Visual FX emitters that copy the grid when a sheet is picked, and flipbook-aware generators.
Playback stays **Fixed fps** (the designer's choice); over-lifetime and random-frame modes are not built.

## Data

- A sheet is a texture whose meta holds `spriteSheet: { columns, rows, frameCount, fps }`
  (`src/assets/spriteSheet.js`). Engine-neutral: it says what the picture is, not how a renderer samples it.
- `columns` / `rows` 1–64 (the emitter flipbook limits), `columns × rows ≥ 2`; `frameCount` 1..cells
  (defaults to every cell; lower it when the last cells are empty).
- `fps`: missing / null = no preferred speed; **0 = the cells are separate stills** (variants, e.g. RPicster
  Random Selection); > 0 = the speed the sheet was drawn for.
- Frames are numbered left to right, then top to bottom, from the top-left cell — the same order as particle
  flipbooks (`flipbookUvRect`).
- Saved through the existing texture meta patch (`updateTextureMeta` → `patch-texture-meta`), like `skyImage`.
- Shipped sheets: RPicster Floaty 32 / 64 / 128 (7×7, no preferred fps) and Random Selection (3×1 stills).

## Grid detection

- `src/assets/spriteSheetDetect.js` (pure) guesses the grid from a coverage image (alpha, or brightness when
  the picture is opaque, e.g. sheets drawn on black). It is a suggestion the author confirms, never applied
  silently.
- Columns and rows are found separately: every equal cut (2–64 cells, ≥ 8 px each) is tried, and a cut line
  passes when it lies on an empty gutter or a sharp edge between frames. The finest passing cut wins (coarser
  cuts pass too; finer ones slice frames). A grid written in the file name (`smoke_8x8.png`) wins when the
  picture divides evenly.
- Grids whose cells are mostly empty are refused (one image with blank space). Edge-only grids need square
  cells (thin streaks pass the edge test on long thin cells).
- Confidence: **high** = name hint, or gutters + square cells + ≥ 3 frames; **medium** = other finest grids;
  **low** = fallbacks (e.g. a strip of square frames with no clear cut lines).
- Frame count drops trailing cells where no pixel shows; faint fading frames still count.
- Measured on Engine Content particle textures (2026-12-19): Floaty 32 / 64 / 128 → 7×7, **48 frames** (the last
  cell is empty; the shipped records now say 48), Random Selection → 3×1, all high; none of the 93 single-frame
  sprites is called a sheet with high confidence (Effect 3 → 2×2 medium, Effect 2 → 1×2 low).

## Generators (until flipbook-aware generation lands)

- Random Generate and AI authoring leave sprite-sheet textures out of their texture lists, so they never put a
  whole sheet on one particle.

## Verify

- Automated: `spriteSheet` (record, cell order matches flipbook UVs, labels), `spriteSheetDetect` (synthetic
  sheets: gutters, trailing empty cells, stills strip, gutterless edges, single image, name hint; plus the shipped
  PNGs decoded with `src/tests/helpers/pngCoverage.js`), `rpicsterVfxTextures` (shipped sheet records).
