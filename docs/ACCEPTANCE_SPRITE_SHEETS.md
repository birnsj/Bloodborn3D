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

## Generators (until flipbook-aware generation lands)

- Random Generate and AI authoring leave sprite-sheet textures out of their texture lists, so they never put a
  whole sheet on one particle.

## Verify

- Automated: `spriteSheet` (record, cell order matches flipbook UVs, labels), `rpicsterVfxTextures` (shipped sheet
  records).
