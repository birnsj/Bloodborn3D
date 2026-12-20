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
- Shipped sheets: RPicster Floaty 32 / 64 / 128 (7×7, no preferred fps) and Random Selection (3×1 stills); Unity Labs Paris CC0 sheets under Flipbooks / Fire, Smoke and Gas, and Combat (grids from the source names, no preferred fps). Flame 02 Temperature and Flame 03 Hollow are exceptions: the file name says 16×4, and the sheet is 16×5. Small Flame 01, Mini, and Smaller are also named 16×4, and the pixels are packed 15×4. Candle Smoke 01 is 20×4 on 1024×512, the Small Flame sheets are 15×4 on 2048×1024, and the Explosion sheets are 5×5 on 1024 or 2048; those pixel sizes do not divide evenly, so Detect may not confirm the name grid. The saved `spriteSheet` record is the grid Visual FX uses.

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

- **Random Generate** (offline): **Emitter** (on by default) and **Flipbook** sit under the hint, each with a **Loop**
  checkbox (on by default, and greyed out while its type is unchecked), a colour-palette slider, and a **Random** checkbox
  (on by default). Sliding the palette turns Random off and uses that colour for that type. Emitter builds the usual spray layers from
  single images. Emitter Loop on keeps those sprays continuous; off fires one burst and stops. Flipbook adds one or
  more extra emitters, each on a sheet with that sheet's grid. Those flipbook emitters stay in place: speed, gravity,
  spread, and turbulence are zero. Colour and blending can vary. Each flipbook gets a size range (min and max
  differ) and randomly grows or shrinks over life. A sheet with no preferred speed plays at
  12 fps. Flipbook Loop on repeats the sheet; off emits one particle, plays the sheet once, and holds the last frame.
  On a stills sheet (Random Selection) the flipbook emitter gets **one randomly chosen still** (fps 0, random first
  frame). Uncheck Emitter and check Flipbook to generate stationary flipbooks alone. Both unchecked does nothing.
- The hint reads texture names from the available ids, plus sample-style words, colours, and look or motion
  words. A smoke hint uses smoke textures. A colour word such as red tints the generated colours. `multicolored` or `rainbow` paints several hues. When Flipbook
  is checked, a sheet name such as floaty prefers that sheet. `floaty` and `random_selection` stay reachable
  for Magic / Environment / Combat family rolls. This is an implementation choice, not a design rule.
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
- Browser check 2026-12-19 on 5174 (draft cancelled, nothing saved): Flipbook unchecked, Generate made Dark Cloud
  with Star 07 / Twirl 01 / Light 01 and 1×1 flipbooks. Checked, Generate made Bright Aura with Floaty 64 on Sparks
  (7×7, 48 frames) and Golden Trail with Floaty 64 on Core and Floaty 128 on Smoke.
- Browser check 2026-12-19 on 5174 (draft cancelled, nothing saved): Emitter and Flipbook both on, Generate made
  Dense Bloom with spray layers plus a Flipbook emitter on Random Selection, Float in place, speed 0, gravity 0,
  max particles 1. Emitter off and Flipbook on made Golden Cloud with only Flipbook 1 and Flipbook 2; the preview
  stayed at the origin while the Floaty frame changed.
- Browser check 2026-12-19 on 5174 (draft cancelled, nothing saved): Loop sits beside Emitter and beside Flipbook,
  both on by default, and each Loop is greyed out while its type is unchecked. Emitter on and Loop off generated
  Slow Mist with emission rate 0, duration 0.23, burst count 13. Emitter off, Flipbook on, Flipbook Loop off
  generated Soft Drift and Dense Wisp: one particle, burst 1, duration equal to lifetime, Loop flipbook off.
  After Floaty finished its 48 frames the Random Selection still stayed put and the sheet did not restart.
  Flipbook Loop on generated Crimson Swirl with duration 0, emission rate 1, and Loop flipbook on.
- Browser check 2026-12-19 on 5174 (draft cancelled, nothing saved): Emitter off and Flipbook on, Wild Swirl
  Flipbook 1 size 0.453–0.671 and Size over life 1.03 → 0.377; Flipbook 3 grew 0.805 → 1.365. A later Generate
  made Bright Drift with size 0.364–0.536 and Size over life 1.112 → 0.619.
- Engine samples (2026-12-19, designer-requested): **Floaty Flipbook** (`fx_sample_floaty_flipbook`) and
  **Star Flipbook** (`fx_sample_star_flipbook`) in Engine Content → Particles. Each is one stationary
  particle. Floaty plays Floaty 128 in place: 7×7, 48 frames, 12 fps. Star plays Random Selection in
  place: 3×1, 3 frames, 1.5 fps, the Edit Image stills preview speed. Both loop. Covered by
  `engineFlipbookSample`.
- Unity Labs engine FX (2026-12-19, designer-requested): one stationary Engine Content particle per
  Unity Labs sheet (`fx_sample_unity_*`). Fire and Smoke and Gas loop at 12 fps. Combat explosions
  play once. Random Generate Flipbook uses these sheets. The Visual FX list and Asset Viewer mark
  flipbook particles.
- Flipbook size (2026-12-20, designer-requested): those samples and Random Generate flipbooks scale
  with camera distance.

## Verify

- Automated: `spriteSheet` (record, cell order matches flipbook UVs, labels), `spriteSheetDetect` (synthetic
  sheets: gutters, trailing empty cells, stills strip, gutterless edges, single image, name hint; plus the shipped
  PNGs decoded with `src/tests/helpers/pngCoverage.js`), `rpicsterVfxTextures` (shipped sheet records),
  `unityLabsVfxFlipbooks` (28 Unity Labs sheets in Flipbooks category folders),
  `lensflareParticleCopies` (15 lensflare stills in Flipbooks / Magic; no sprite-sheet record),
  Browser-checked 2026-12-19 on 5174: Flipbooks shows Fire 11, Smoke and Gas 10, and Combat 7; Explosion 00
  opens as a 5×5 sheet numbered 1–25. Nothing saved.
  `imageEditSpriteSheet` (draft ↔ record, preview speed, detection text, panel wiring, control-level help only),
  `particleSpriteSheet` (grid copy, fps rule, texture pick / reset, Use texture grid check, new-grid frame count,
  frames stepping through the sheet, one-click edits as undo steps, help, Random Generate Flipbook checkbox, Loop checkboxes),
  `engineFlipbookSample` (Engine Content Floaty Flipbook uses the Floaty 128 grid; Star Flipbook uses the Random Selection 3×1 grid).
