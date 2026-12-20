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

## Edit Image → Sprite Sheet

- Double-click a texture (or right-click → Edit Image): the **Sprite Sheet** section shows the saved grid and
  draws it over the picture — accent cell lines, frame numbers in play order once cells are ≥ 36 screen px,
  cells past the frame count dimmed, empty cells (no pixel shows) dashed.
- Fields: **Columns**, **Rows**, **Frames** (changing the grid resets Frames to every cell), **Speed** (No preferred
  speed / Animation fps / Separate stills), **Fps** when Animation. **Detect grid** fills them from the pixels
  and lists other grids it could be; nothing is saved until **Save sheet**. **Revert** returns to the saved grid.
  1 × 1 means "not a sheet" (Save becomes **Remove sheet**).
- A looping preview cuts frames from the saved picture (stills step slowly; no preferred speed plays at 12 fps).
- The grid belongs to the texture as saved, so the section and overlay are only live while the picture has no
  unsaved edits (rotate, crop, size, adjust, upscale); the overlay hides while cropping. Not offered for Project
  Art / OpenArt images or the default Engine sample.
- Saves at once through the texture meta patch (like Skybox image); it is an asset save, not a level edit, so it
  is not on the level Undo stack — Revert / Save again change it back.
- Pixels are read only once a grid exists or Detect is pressed (large textures are not scanned on open).
- Browser-checked 2026-12-19 on 5174: Floaty 128 shows 7×7 numbered 1–48 with the 49th cell dimmed; Detect reports
  "7×7, 48 frames (high confidence, empty gaps between frames)"; Random Selection shows 3×1 stills; editing Rows
  redraws the grid and enables Save / Revert; Revert restores it. Nothing was saved during the check.

## Visual FX emitters

- The emitter **Texture** picker groups Particle textures / **Sprite sheets** (labelled with their grid, e.g.
  "· 7×7, 48 frames", "· 3×1 stills") / Other textures.
- Picking a sheet **copies** its grid into the emitter flipbook (designer choice: existing effects never change
  behind your back): columns, rows, frame count, first frame 1, loop on, and Fixed fps = the sheet's fps, 0 for
  stills, or — with no preferred speed — `frameCount ÷ average lifetime` (every frame once per particle life,
  1–120; short-lived emitters hit the 120 cap).
- Leaving a sheet for a single image resets the flipbook to 1 × 1 only when it still used that sheet's grid.
- A sheet texture shows "Sprite sheet 7×7, 48 frames"; **Use texture grid** appears when the emitter's grid no
  longer matches and copies it again.
- New fields: **Frames / first frame** (first frame numbered from 1 like Edit Image; with fps 0 it picks the still
  every particle shows) and **Loop flipbook**. Changing columns / rows now plays every cell from the first
  (before, a new grid kept frame count 1 and showed a single frame).
- Texture pick, Use texture grid and Loop are one undo step each (Visual FX draft Undo); scrub fields stay
  gestures.
- One emitter uses one texture: mix sheets and single images with separate emitters (already supported).
- Playback modes beyond Fixed fps (over lifetime, random frame per particle) are not built — designer choice.
- Browser-checked 2026-12-19 on 5174 (draft only, cancelled): picker groups 93 / 4 / 105; picking Floaty 64 on
  Warm Flame "Hot glow" gave 7 × 7, 48 frames, first 1, loop, fps 120 (lifetime 0.28–0.48 s); Undo restored the
  light texture and 1 × 1 in one step. The preview particles were too small to judge individual frames by eye;
  frame stepping is covered by `particleSpriteSheet`.

## Generators

- **Random Generate** (offline): the texture pool includes sheets. An emitter that draws a sheet gets the sheet's
  grid as its flipbook (`flipbookFromSpriteSheet`), with the same speed rule as picking it by hand. On a stills
  sheet (Random Selection) each emitter gets **one randomly chosen still** (fps 0, random first frame); it does not
  pick a new still per particle (that would need a random-frame mode, which is not built).
- Family keywords decide which textures a family draws from. `floaty` was added to Magic and Environment and
  `random_selection` to Magic and Combat so the RPicster sheets are reachable; the other RPicster single sprites
  are still reached only through the fallback pool. This is an implementation choice, not a design rule.
- **AI authoring**: the prompt lists single images (no flipbook) apart from sheets, each with its columns, rows,
  frame count and whether it is an animation or stills. After the reply is parsed, every emitter on a sheet gets
  the sheet's columns, rows and frame count (`fitEffectFlipbooks`), whatever the model wrote. The sheet's speed wins
  when it has one; otherwise a positive model fps is kept, else every frame plays once per lifetime. A model
  first frame is kept when it is in range (it chooses the still on a stills sheet). A locked `flipbook`
  (`parameterLocks`) is left as it is. Emitters on single images are not touched.
- No paid or local LLM call was made while building this; the AI path is covered by mocked replies in
  `particleSpriteSheet`.
- Browser check 2026-12-19 (dev editor, Visual FX on Warm Flame, draft cancelled, nothing saved): Random generate
  "magic" — the third Generate put Floaty 64 on the shown emitter with cols 7 / rows 7 / fps 58, Frames 48, first 1,
  Loop on, and no Use texture grid button (the grid matches); the preview drew the particles. In the same page,
  with the real registry, 60 seeds gave Random Selection emitters 3 × 1 / fps 0 / one still and Floaty emitters
  7 × 7 / 48 frames; the AI system prompt listed the four sheets with their grids.
- **Not hand-checked:** a sheet effect in editor Play and in `player.html`. No saved effect uses a sheet yet, and
  making one would save a diagnostic asset. Both play flipbooks through the shared runtime (`flipbookUvRect`), which
  is unchanged by this work.

## Verify

- Automated: `spriteSheet` (record, cell order matches flipbook UVs, labels), `spriteSheetDetect` (synthetic
  sheets: gutters, trailing empty cells, stills strip, gutterless edges, single image, name hint; plus the shipped
  PNGs decoded with `src/tests/helpers/pngCoverage.js`), `rpicsterVfxTextures` (shipped sheet records),
  `imageEditSpriteSheet` (draft ↔ record, preview speed, detection text, panel wiring, control-level help only),
  `particleSpriteSheet` (grid copy, fps rule, texture pick / reset, Use texture grid check, new-grid frame count,
  frames stepping through the sheet, one-click edits as undo steps, help).
